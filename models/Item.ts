import mongoose, { Schema, Document, Model } from "mongoose";

export type ItemType = "lost" | "found";
export type ItemCategory =
  | "electronics"
  | "keys"
  | "id_cards"
  | "wallets"
  | "accessories"
  | "water_bottles"
  | "books"
  | "other";
export type ItemStatus = "active" | "resolved";

export interface IItem extends Document {
  _id: mongoose.Types.ObjectId;
  type: ItemType;
  name: string;
  category: ItemCategory;
  description: string;
  location: string;
  itemDate: Date;
  reportedBy: mongoose.Types.ObjectId;
  status: ItemStatus;
  resolvedClaimId?: mongoose.Types.ObjectId;
  photoStorageKey?: string; // Private server disk storage key (select: false)
  secretVerificationData?: string; // Private verification answers (select: false)
  createdAt: Date;
  updatedAt: Date;
}

const ItemSchema = new Schema<IItem>(
  {
    type: {
      type: String,
      enum: ["lost", "found"],
      required: [true, "Item type is required"],
      index: true,
    },
    name: {
      type: String,
      required: [true, "Item name is required"],
      trim: true,
      maxlength: 120,
    },
    category: {
      type: String,
      enum: [
        "electronics",
        "keys",
        "id_cards",
        "wallets",
        "accessories",
        "water_bottles",
        "books",
        "other",
      ],
      required: [true, "Item category is required"],
      index: true,
    },
    description: {
      type: String,
      required: [true, "Item description is required"],
      trim: true,
      maxlength: 2000,
    },
    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
      maxlength: 200,
    },
    itemDate: {
      type: Date,
      required: [true, "Date is required"],
      default: Date.now,
    },
    reportedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Reporter user ID is required"],
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "resolved"],
      default: "active",
      required: true,
      index: true,
    },
    resolvedClaimId: {
      type: Schema.Types.ObjectId,
      ref: "Claim",
      default: null,
    },
    // Strictly private: NEVER selected by default or returned in student responses
    photoStorageKey: {
      type: String,
      select: false,
      default: null,
    },
    // Strictly private: NEVER selected by default or returned to browser
    secretVerificationData: {
      type: String,
      select: false,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fast browse, category filtering, and status matching
ItemSchema.index({ status: 1, type: 1, category: 1, createdAt: -1 });

// Compound index for user activity tab ("My Reports")
ItemSchema.index({ reportedBy: 1, createdAt: -1 });

// Text index for search discovery across name, description, and campus location
ItemSchema.index({
  name: "text",
  description: "text",
  location: "text",
});

export const Item: Model<IItem> =
  mongoose.models.Item || mongoose.model<IItem>("Item", ItemSchema);
