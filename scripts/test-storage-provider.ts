import crypto from "crypto";
import {
  saveSecureUpload,
  readSecureUpload,
  deleteSecureUpload,
  validateImageMagicBytes,
  LocalStorageBackend,
  R2StorageBackend,
  setStorageBackendOverride,
  getStorageBackend,
  MAX_FILE_SIZE,
} from "../lib/storage/upload";

// Mock R2 Bucket for testing Cloudflare R2 operations
class MockR2Bucket {
  private store: Map<string, { buffer: Buffer; httpMetadata?: { contentType: string } }> = new Map();

  async put(key: string, data: any, options?: { httpMetadata?: { contentType: string } }): Promise<void> {
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    this.store.set(key, { buffer, httpMetadata: options?.httpMetadata });
  }

  async get(key: string): Promise<any | null> {
    const item = this.store.get(key);
    if (!item) return null;
    return {
      arrayBuffer: async () => item.buffer.buffer.slice(
        item.buffer.byteOffset,
        item.buffer.byteOffset + item.buffer.byteLength
      ),
      httpMetadata: item.httpMetadata,
    };
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}

async function runStorageTests() {
  console.log("=================================================================");
  console.log("   Foundit: Storage Abstraction (Local & Cloudflare R2) Tests    ");
  console.log("=================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, msg: string) {
    total++;
    if (!condition) {
      console.error(`❌ FAIL: ${msg}`);
      throw new Error(`Test assertion failed: ${msg}`);
    }
    passed++;
    console.log(`✓ PASS: ${msg}`);
  }

  // Create valid sample image buffers with authentic magic bytes
  const validJpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    crypto.randomBytes(32),
  ]);

  const validPng = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]),
    crypto.randomBytes(32),
  ]);

  const validWebp = Buffer.concat([
    Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
    crypto.randomBytes(32),
  ]);

  const fakeImage = Buffer.concat([
    Buffer.from("NOT_AN_IMAGE_FILE_PAYLOAD_HERE"),
    crypto.randomBytes(32),
  ]);

  // ─────────────────────────────────────────────────────────────
  // 1. Image Magic-Byte Binary Verification
  // ─────────────────────────────────────────────────────────────
  console.log("--- 1. Image Magic-Byte Binary Verification ---");
  {
    assert(validateImageMagicBytes(validJpeg), "JPEG magic bytes validated");
    assert(validateImageMagicBytes(validPng), "PNG magic bytes validated");
    assert(validateImageMagicBytes(validWebp), "WebP magic bytes validated");
    assert(!validateImageMagicBytes(fakeImage), "Non-image payload rejected by magic bytes");
    assert(!validateImageMagicBytes(Buffer.from([0x00, 0x01])), "Short truncated buffer rejected");
  }

  // ─────────────────────────────────────────────────────────────
  // 2. Default Local Filesystem Backend
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 2. Default Local Filesystem Backend ---");
  {
    setStorageBackendOverride(null);
    const backend = await getStorageBackend();
    assert(backend.getProviderName() === "local", "Default provider resolves to 'local'");

    // Test save and read on local disk
    const testFile = new File([validJpeg], "test.jpg", { type: "image/jpeg" });
    const { storageKey, mimeType } = await saveSecureUpload(testFile, "items");
    assert(mimeType === "image/jpeg", "MIME type matches image/jpeg");
    assert(storageKey.endsWith(".jpg"), "Storage key has .jpg extension");

    const readResult = await readSecureUpload(storageKey, "items");
    assert(readResult !== null, "File read from local storage succeeds");
    assert(readResult?.mimeType === "image/jpeg", "Read MIME type preserved");
    assert(readResult!.buffer.length === validJpeg.length, "File content length matches");

    // Cleanup
    await deleteSecureUpload(storageKey, "items");
    const afterDelete = await readSecureUpload(storageKey, "items");
    assert(afterDelete === null, "Deleted file returns null");
  }

  // ─────────────────────────────────────────────────────────────
  // 3. Cloudflare R2 Storage Backend
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 3. Cloudflare R2 Storage Backend ---");
  {
    const mockR2 = new MockR2Bucket();
    const r2Backend = new R2StorageBackend(mockR2);
    setStorageBackendOverride(r2Backend);

    const active = await getStorageBackend();
    assert(active.getProviderName() === "r2", "Overridden provider resolves to 'r2'");

    // Test save to R2
    const testPngFile = new File([validPng], "evidence.png", { type: "image/png" });
    const { storageKey: r2Key, mimeType: r2Mime } = await saveSecureUpload(testPngFile, "claims");
    assert(r2Mime === "image/png", "R2 upload returns image/png");
    assert(r2Key.endsWith(".png"), "R2 storage key ends with .png");
    assert(mockR2.has(`claims/${r2Key}`), "R2 bucket contains object with 'claims/' prefix");

    // Test read from R2
    const readR2 = await readSecureUpload(r2Key, "claims");
    assert(readR2 !== null, "File read from R2 succeeds");
    assert(readR2?.mimeType === "image/png", "Read MIME type preserved from R2 httpMetadata");
    assert(readR2!.buffer.length === validPng.length, "R2 file content length matches exactly");

    // Test delete from R2
    await deleteSecureUpload(r2Key, "claims");
    assert(!mockR2.has(`claims/${r2Key}`), "Object deleted from R2 bucket");
    const afterR2Delete = await readSecureUpload(r2Key, "claims");
    assert(afterR2Delete === null, "Deleted R2 object returns null");
  }

  // ─────────────────────────────────────────────────────────────
  // 4. Input Validation & Error Handling on Both Backends
  // ─────────────────────────────────────────────────────────────
  console.log("\n--- 4. Input Validation & Error Handling ---");
  {
    // Directory traversal attempt
    try {
      await readSecureUpload("../../../etc/passwd", "items");
      assert(false, "Directory traversal should throw");
    } catch (err: any) {
      assert(err.message.includes("Invalid storage key"), "Directory traversal rejected");
    }

    // MIME type spoofing attack (File says image/png but content is executable / text)
    const spoofedFile = new File([fakeImage], "malicious.png", { type: "image/png" });
    try {
      await saveSecureUpload(spoofedFile, "items");
      assert(false, "MIME spoofed file should throw");
    } catch (err: any) {
      assert(err.message.includes("does not match a valid image format"), "MIME spoofing blocked");
    }

    // Disallowed file extension / MIME type (e.g. PDF or SVG)
    const pdfFile = new File([Buffer.from("%PDF-1.4...")], "doc.pdf", { type: "application/pdf" });
    try {
      await saveSecureUpload(pdfFile, "items");
      assert(false, "Disallowed file type should throw");
    } catch (err: any) {
      assert(err.message.includes("Invalid file type"), "Disallowed MIME type blocked");
    }

    // Size limit enforcement (> 5 MB)
    const oversizedBuffer = Buffer.concat([validJpeg, crypto.randomBytes(MAX_FILE_SIZE + 1024)]);
    const oversizedFile = new File([oversizedBuffer], "huge.jpg", { type: "image/jpeg" });
    try {
      await saveSecureUpload(oversizedFile, "items");
      assert(false, "Oversized file should throw");
    } catch (err: any) {
      assert(err.message.includes("exceeds maximum allowed size"), "5 MB size limit enforced");
    }
  }

  // Reset override
  setStorageBackendOverride(null);

  console.log("\n=================================================================");
  console.log(`   Storage Test Suite Complete: ${passed}/${total} assertions passed!`);
  console.log("=================================================================\n");
}

runStorageTests().catch((err) => {
  console.error("Storage tests failed:", err);
  process.exit(1);
});
