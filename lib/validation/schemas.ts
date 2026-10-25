import { z } from "zod";
import mongoose from "mongoose";

const objectIdSchema = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: "Invalid MongoDB ObjectId format",
});

const categoryEnum = z.enum([
  "electronics",
  "keys",
  "id_cards",
  "wallets",
  "accessories",
  "water_bottles",
  "books",
  "other",
]);

export const reportLostSchema = z.object({
  name: z.string().trim().min(2, "Item name must be at least 2 characters").max(120, "Item name cannot exceed 120 characters"),
  category: categoryEnum,
  description: z.string().trim().min(5, "Description must be at least 5 characters").max(2000, "Description cannot exceed 2000 characters"),
  location: z.string().trim().min(2, "Location must be at least 2 characters").max(200, "Location cannot exceed 200 characters"),
  itemDate: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  contactPreference: z.string().trim().max(100).optional(),
  secretVerificationData: z.string().trim().max(1000).optional(),
});

export const reportFoundSchema = z.object({
  name: z.string().trim().min(2, "Item name must be at least 2 characters").max(120, "Item name cannot exceed 120 characters"),
  category: categoryEnum,
  description: z.string().trim().min(5, "Description must be at least 5 characters").max(2000, "Description cannot exceed 2000 characters"),
  location: z.string().trim().min(2, "Location must be at least 2 characters").max(200, "Location cannot exceed 200 characters"),
  itemDate: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: "Invalid date format",
  }),
  custodyLocation: z.string().trim().max(200).optional(),
  secretVerificationData: z.string().trim().max(1000).optional(),
});

export const submitClaimSchema = z.object({
  itemId: objectIdSchema,
  descriptionProof: z.string().trim().min(10, "Please provide at least 10 characters describing proof of ownership").max(3000, "Proof cannot exceed 3000 characters"),
  lossDateLocation: z.string().trim().max(500).optional(),
});

export const adminClaimDecisionSchema = z.object({
  action: z.enum(["approve", "reject"]),
  adminNotes: z.string().trim().max(1000).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100, "Name cannot exceed 100 characters"),
  department: z.string().trim().min(2, "Department must be at least 2 characters").max(100).optional(),
  year: z.string().trim().max(50).optional(),
  studentId: z.string().trim().min(2, "Student ID must be at least 2 characters").max(50, "Student ID cannot exceed 50 characters").optional(),
});

export const googleCallbackQuerySchema = z.object({
  code: z.string().min(1, "Authorization code is required").optional(),
  state: z.string().min(1, "State is required").optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

export const updateItemStatusSchema = z.object({
  status: z.enum(["active", "resolved"]),
});


