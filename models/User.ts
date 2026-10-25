import mongoose, { Schema, Document, Model } from "mongoose";

export type UserRole = "student" | "admin";
export type EnrollmentStatus = "unverified" | "in_person_verified";
export type AuthProvider = "google" | "demo";

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: UserRole;
  googleId?: string;
  studentId?: string;
  isProfileComplete: boolean;
  enrollmentStatus: EnrollmentStatus;
  authProvider: AuthProvider;
  department?: string;
  year?: string;
  avatarInitials: string;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
      required: true,
      index: true,
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true,
      trim: true,
      index: true,
    },
    studentId: {
      type: String,
      sparse: true,
      trim: true,
      maxlength: 50,
      index: true,
    },
    isProfileComplete: {
      type: Boolean,
      default: false,
      required: true,
    },
    enrollmentStatus: {
      type: String,
      enum: ["unverified", "in_person_verified"],
      default: "unverified",
      required: true,
    },
    authProvider: {
      type: String,
      enum: ["google", "demo"],
      default: "demo",
      required: true,
    },
    department: {
      type: String,
      trim: true,
      default: "General",
    },
    year: {
      type: String,
      trim: true,
      default: "1st Year",
    },
    avatarInitials: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 4,
    },
    verifiedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    verifiedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent model overwrite in development hot reloading
export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
