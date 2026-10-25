import mongoose, { Schema, Document, Model } from "mongoose";

export type ClaimStatus = "pending" | "approved" | "rejected";

export interface IClaim extends Document {
  _id: mongoose.Types.ObjectId;
  itemId: mongoose.Types.ObjectId;
  claimantId: mongoose.Types.ObjectId;
  descriptionProof: string;
  lossDateLocation?: string;
  evidencePhotoStorageKey?: string; // Private server storage key (select: false)
  status: ClaimStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  adminNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ClaimSchema = new Schema<IClaim>(
  {
    itemId: {
      type: Schema.Types.ObjectId,
      ref: "Item",
      required: [true, "Item ID is required"],
      index: true,
    },
    claimantId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Claimant ID is required"],
      index: true,
    },
    descriptionProof: {
      type: String,
      required: [true, "Description of ownership proof is required"],
      trim: true,
      maxlength: 3000,
    },
    lossDateLocation: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    // Private pre-loss evidence photo: NEVER selected by default or returned to unauthorized users
    evidencePhotoStorageKey: {
      type: String,
      select: false,
      default: null,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true,
      index: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    adminNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

// Fast lookup of pending claims for a specific item during admin review and transaction approval
ClaimSchema.index({ itemId: 1, status: 1 });

// User activity claims tab ("My Activity → My Claims")
ClaimSchema.index({ claimantId: 1, createdAt: -1 });

// Unique active claim index: prevents duplicate active (pending or approved) claims by the same claimant
ClaimSchema.index(
  { itemId: 1, claimantId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ["pending", "approved"] } },
    name: "unique_active_claim_per_claimant_item",
  }
);

// Unique approved claim index: guarantees at most one approved claim per item across all claimants
ClaimSchema.index(
  { itemId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "approved" },
    name: "unique_approved_claim_per_item",
  }
);

export const Claim: Model<IClaim> =
  mongoose.models.Claim || mongoose.model<IClaim>("Claim", ClaimSchema);
