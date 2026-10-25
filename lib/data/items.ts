import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { Item, ItemType, ItemCategory, ItemStatus } from "@/models/Item";
import { formatRelativeTime } from "@/lib/utils/format";

export interface SerializedItem {
  id: string;
  type: ItemType;
  name: string;
  category: ItemCategory;
  description: string;
  location: string;
  itemDate: string;
  status: ItemStatus;
  relativeTime: string;
  createdAt: string;
  reportedById?: string;
}

/**
 * Sanitizes an item document to strictly guarantee that no private storage keys
 * or secret verification data are exposed to students or client responses.
 */
function sanitizeItem(item: any): SerializedItem {
  return {
    id: item._id.toString(),
    type: item.type,
    name: item.name,
    category: item.category,
    description: item.description,
    location: item.location,
    itemDate: new Date(item.itemDate).toISOString(),
    status: item.status,
    relativeTime: formatRelativeTime(item.itemDate || item.createdAt),
    createdAt: new Date(item.createdAt).toISOString(),
    reportedById: item.reportedBy ? item.reportedBy.toString() : undefined,
  };
}

/**
 * Retrieves the most recently reported found items for the Home feed.
 * Strictly filters by type: 'found' and status: 'active'.
 */
export async function getRecentlyFoundItems(limit = 4): Promise<SerializedItem[]> {
  try {
    await connectToDatabase();

    const items = await Item.find({
      type: "found",
      status: "active",
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .maxTimeMS(4000)
      .lean();

    return items.map(sanitizeItem);
  } catch (err: any) {
    // Graceful fallback for serverless edge rendering:
    // Log sanitized error without leaking connection credentials, and return empty feed
    console.error("Failed to fetch recently found items for homepage:", err?.message || "Database query failed");
    return [];
  }
}

export interface BrowseFilters {
  query?: string;
  category?: string;
  type?: "lost" | "found" | "all";
  status?: "active" | "resolved" | "all";
  limit?: number;
}

/**
 * Retrieves items for the Browse screen with category filtering and keyword search.
 */
export async function getBrowseItems(filters: BrowseFilters = {}): Promise<SerializedItem[]> {
  await connectToDatabase();

  const conditions: any = {};

  // Status filter (default to active items)
  if (filters.status && filters.status !== "all") {
    conditions.status = filters.status;
  } else if (!filters.status) {
    conditions.status = "active";
  }

  // Type filter
  if (filters.type && filters.type !== "all") {
    conditions.type = filters.type;
  }

  // Category filter
  if (filters.category && filters.category !== "all") {
    conditions.category = filters.category.toLowerCase().replace(/[\s-]/g, "_");
  }

  // Search keyword across name, description, location
  if (filters.query && filters.query.trim()) {
    const q = filters.query.trim();
    conditions.$or = [
      { name: { $regex: q, $options: "i" } },
      { description: { $regex: q, $options: "i" } },
      { location: { $regex: q, $options: "i" } },
    ];
  }

  const limit = filters.limit || 50;

  const items = await Item.find(conditions)
    .sort({ createdAt: -1 })
    .limit(limit)
    .maxTimeMS(4000)
    .lean();

  return items.map(sanitizeItem);
}

/**
 * Retrieves a single item by its MongoDB ObjectId.
 * Returns null if the ID is malformed or the item is not found.
 */
export async function getItemById(id: string): Promise<SerializedItem | null> {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  await connectToDatabase();

  const item = await Item.findById(id).maxTimeMS(4000).lean();
  if (!item) {
    return null;
  }

  return sanitizeItem(item);
}
