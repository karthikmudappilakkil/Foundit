import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { getEnv } from "@/lib/env";

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/**
 * Validates the file buffer magic bytes to ensure the content matches an allowed image format.
 * Prevents file-extension / MIME spoofing attacks.
 */
export function validateImageMagicBytes(buffer: Buffer | Uint8Array): boolean {
  if (buffer.length < 12) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return true;
  }

  // WebP: RIFF ... WEBP (52 49 46 46 .... 57 45 42 50)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return true;
  }

  return false;
}

/**
 * Storage backend interface supporting both local filesystem and Cloudflare R2 object storage.
 */
export interface StorageBackend {
  save(key: string, buffer: Buffer, mimeType: string, subfolder: "items" | "claims"): Promise<void>;
  read(key: string, subfolder: "items" | "claims"): Promise<{ buffer: Buffer; mimeType: string } | null>;
  delete(key: string, subfolder: "items" | "claims"): Promise<void>;
  getProviderName(): "local" | "r2";
}

/**
 * Local filesystem storage provider (used in development, Docker, and non-Cloudflare environments).
 */
export class LocalStorageBackend implements StorageBackend {
  getProviderName(): "local" {
    return "local";
  }

  private getStoragePath(): string {
    return process.env.SECURE_STORAGE_PATH || "./storage/secure-uploads";
  }

  async save(key: string, buffer: Buffer, _mimeType: string, subfolder: "items" | "claims"): Promise<void> {
    const targetDir = path.resolve(process.cwd(), this.getStoragePath(), subfolder);
    await fs.mkdir(targetDir, { recursive: true });
    const filePath = path.join(targetDir, key);
    await fs.writeFile(filePath, buffer);
  }

  async read(key: string, subfolder: "items" | "claims"): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const filePath = path.resolve(process.cwd(), this.getStoragePath(), subfolder, key);
    try {
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(key).toLowerCase();
      const mimeType =
        ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".png"
          ? "image/png"
          : ext === ".webp"
          ? "image/webp"
          : "application/octet-stream";
      return { buffer, mimeType };
    } catch (err: any) {
      if (err.code === "ENOENT") {
        return null;
      }
      throw err;
    }
  }

  async delete(key: string, subfolder: "items" | "claims"): Promise<void> {
    const filePath = path.resolve(process.cwd(), this.getStoragePath(), subfolder, key);
    try {
      await fs.unlink(filePath);
    } catch (err: any) {
      if (err.code !== "ENOENT") {
        console.error(`Failed to clean up orphaned local file ${key}:`, err?.message);
      }
    }
  }
}

/**
 * Cloudflare R2 storage provider (used in production on Cloudflare Workers).
 * Files are private, encrypted at rest, and accessible only via authorized server routes.
 */
export class R2StorageBackend implements StorageBackend {
  private bucket: any;

  constructor(bucket: any) {
    this.bucket = bucket;
  }

  getProviderName(): "r2" {
    return "r2";
  }

  async save(key: string, buffer: Buffer, mimeType: string, subfolder: "items" | "claims"): Promise<void> {
    const objectKey = `${subfolder}/${key}`;
    await this.bucket.put(objectKey, buffer, {
      httpMetadata: { contentType: mimeType },
      customMetadata: { subfolder, key },
    });
  }

  async read(key: string, subfolder: "items" | "claims"): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const objectKey = `${subfolder}/${key}`;
    const obj = await this.bucket.get(objectKey);
    if (!obj) {
      return null;
    }

    const arrayBuffer = await obj.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = path.extname(key).toLowerCase();
    const mimeType =
      obj.httpMetadata?.contentType ||
      (ext === ".jpg" || ext === ".jpeg"
        ? "image/jpeg"
        : ext === ".png"
        ? "image/png"
        : ext === ".webp"
        ? "image/webp"
        : "application/octet-stream");

    return { buffer, mimeType };
  }

  async delete(key: string, subfolder: "items" | "claims"): Promise<void> {
    const objectKey = `${subfolder}/${key}`;
    try {
      await this.bucket.delete(objectKey);
    } catch (err: any) {
      console.error(`Failed to delete R2 object ${objectKey}:`, err?.message);
    }
  }
}

// Global hook for test mocking or manual backend selection
let activeBackendOverride: StorageBackend | null = null;

export function setStorageBackendOverride(backend: StorageBackend | null): void {
  activeBackendOverride = backend;
}

/**
 * Resolves the active storage backend.
 * 1. Checks manual test override.
 * 2. Checks Cloudflare R2 bucket binding (in Cloudflare Workers environment).
 * 3. Falls back to local filesystem storage (development, test scripts, and Docker).
 */
export async function getStorageBackend(): Promise<StorageBackend> {
  if (activeBackendOverride) {
    return activeBackendOverride;
  }

  // Check Cloudflare Workers global scope binding
  if (typeof (globalThis as any).SECURE_UPLOADS_BUCKET !== "undefined") {
    return new R2StorageBackend((globalThis as any).SECURE_UPLOADS_BUCKET);
  }

  // Check OpenNext Cloudflare context binding
  try {
    const openNext = await import("@opennextjs/cloudflare");
    if (typeof openNext.getCloudflareContext === "function") {
      const ctx = openNext.getCloudflareContext();
      const env = ctx?.env as any;
      if (env?.SECURE_UPLOADS_BUCKET) {
        return new R2StorageBackend(env.SECURE_UPLOADS_BUCKET);
      }
    }
  } catch {
    // Not executing inside OpenNext Cloudflare worker context
  }

  // Default to local filesystem storage
  return new LocalStorageBackend();
}

/**
 * Saves a file securely outside the public web root using random UUID storage keys.
 * Never preserves or uses client-supplied filenames.
 */
export async function saveSecureUpload(
  file: File,
  subfolder: "items" | "claims"
): Promise<{ storageKey: string; mimeType: string }> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      `File exceeds maximum allowed size of 5 MB (size: ${(file.size / 1024 / 1024).toFixed(2)} MB)`
    );
  }

  const mimeType = file.type.toLowerCase();
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    throw new Error(`Invalid file type: ${mimeType}. Allowed formats: JPEG, PNG, WebP`);
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (!validateImageMagicBytes(buffer)) {
    throw new Error("File content signature does not match a valid image format");
  }

  const ext = MIME_TO_EXTENSION[mimeType] || ".bin";
  const storageKey = `${crypto.randomUUID()}${ext}`;

  const backend = await getStorageBackend();
  await backend.save(storageKey, buffer, mimeType, subfolder);

  return { storageKey, mimeType };
}

/**
 * Reads a securely stored upload file for authorized streaming.
 */
export async function readSecureUpload(
  storageKey: string,
  subfolder: "items" | "claims"
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  // Prevent directory traversal attacks
  const safeFilename = path.basename(storageKey);
  if (safeFilename !== storageKey) {
    throw new Error("Invalid storage key detected");
  }

  const backend = await getStorageBackend();
  return backend.read(safeFilename, subfolder);
}

/**
 * Safely removes a securely stored upload if validation, database persistence,
 * or concurrent transaction conflict occurs. Prevents orphaned storage leaks.
 */
export async function deleteSecureUpload(
  storageKey: string | null | undefined,
  subfolder: "items" | "claims"
): Promise<void> {
  if (!storageKey) return;

  const safeFilename = path.basename(storageKey);
  if (safeFilename !== storageKey) return;

  const backend = await getStorageBackend();
  await backend.delete(safeFilename, subfolder);
}
