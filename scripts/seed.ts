import mongoose from "mongoose";
import { User, Item, Claim, Notification } from "../models";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/foundit";

async function seed() {
  console.log(`Connecting to MongoDB at: ${MONGODB_URI}`);
  await mongoose.connect(MONGODB_URI);
  console.log("Connected successfully.");

  // Clear existing collections
  console.log("Clearing existing data...");
  await User.deleteMany({});
  await Item.deleteMany({});
  await Claim.deleteMany({});
  await Notification.deleteMany({});

  // 1. Seed Users (Matching Reference Mockups)
  console.log("Seeding users...");
  const studentSidharth = await User.create({
    name: "Sidharth K",
    email: "sidharth.k@college.ac.in",
    role: "student",
    department: "B.Tech CSE",
    year: "2nd Year",
    avatarInitials: "SK",
  });

  const adminUser = await User.create({
    name: "Campus Security Admin",
    email: "admin@college.ac.in",
    role: "admin",
    department: "Campus Safety & Administration",
    year: "Staff",
    avatarInitials: "CA",
  });

  const studentNeha = await User.create({
    name: "Neha P",
    email: "neha.p@college.ac.in",
    role: "student",
    department: "B.Tech ECE",
    year: "3rd Year",
    avatarInitials: "NP",
  });

  const studentArun = await User.create({
    name: "Arun M",
    email: "arun.m@college.ac.in",
    role: "student",
    department: "B.Tech ME",
    year: "4th Year",
    avatarInitials: "AM",
  });

  console.log(`Seeded ${await User.countDocuments()} users.`);

  // 2. Seed Items (Matching Screens 2, 3, 4, 8)
  console.log("Seeding campus items...");

  // Laptop (Found in Admin Block, referenced on Screen 3, 4, 10)
  const itemLaptop = await Item.create({
    type: "found",
    name: "Laptop",
    category: "electronics",
    description:
      "Grey laptop, looks like a Dell. Found near the seminar hall. Please provide accurate details to claim.",
    location: "Admin Block, 2nd Floor",
    itemDate: new Date("2026-09-05T15:15:00Z"),
    reportedBy: adminUser._id,
    status: "active",
    secretVerificationData: "Dell XPS 13, serial ending in 9821, Python sticker on lid.",
  });

  // Smartphone (Found - Library, Screen 2)
  const itemPhone = await Item.create({
    type: "found",
    name: "Smartphone",
    category: "electronics",
    description: "Blue smartphone found on the second floor study table.",
    location: "Library",
    itemDate: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
    reportedBy: adminUser._id,
    status: "active",
  });

  // Keys (Found - Library, Screen 3)
  const itemKeys = await Item.create({
    type: "found",
    name: "Keys",
    category: "keys",
    description: "Set of three keys with a blue college lanyard attached.",
    location: "Library",
    itemDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // 1 day ago
    reportedBy: adminUser._id,
    status: "active",
  });

  // Earbuds (Found - Main Building, Screen 3, 10)
  const itemEarbuds = await Item.create({
    type: "found",
    name: "Earbuds",
    category: "accessories",
    description: "White wireless earbuds charging case found in room 302.",
    location: "Main Building",
    itemDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
    reportedBy: adminUser._id,
    status: "active",
  });

  // Notebook (Found - Class Block, Screen 3)
  const itemNotebook = await Item.create({
    type: "found",
    name: "Notebook",
    category: "books",
    description: "Spiral bound mathematics notes with green cover.",
    location: "Class Block",
    itemDate: new Date(Date.now() - 48 * 60 * 60 * 1000),
    reportedBy: adminUser._id,
    status: "active",
  });

  // Water Bottle (Found - Sports Complex, Screen 3, 8 resolved)
  const itemWaterBottle = await Item.create({
    type: "found",
    name: "Water Bottle",
    category: "water_bottles",
    description: "Silver insulated stainless steel water bottle.",
    location: "Sports Complex",
    itemDate: new Date("2026-08-28T10:00:00Z"),
    reportedBy: studentSidharth._id,
    status: "resolved",
  });

  // Lost Item: Student ID Card (Screen 8)
  const itemLostID = await Item.create({
    type: "lost",
    name: "Student ID Card",
    category: "id_cards",
    description: "Lost my college ID card between LH1 and the central cafeteria.",
    location: "Class Block",
    itemDate: new Date("2026-09-03T11:00:00Z"),
    reportedBy: studentSidharth._id,
    status: "active",
  });

  // Lost Item: Black Wallet (Screen 8)
  const itemLostWallet = await Item.create({
    type: "lost",
    name: "Black Wallet",
    category: "wallets",
    description: "Black leather bi-fold wallet lost during lunch break.",
    location: "Canteen",
    itemDate: new Date("2026-08-21T13:30:00Z"),
    reportedBy: studentSidharth._id,
    status: "active",
  });

  console.log(`Seeded ${await Item.countDocuments()} items.`);

  // 3. Seed Claims (Matching Screen 8 and Screen 10 Admin Review)
  console.log("Seeding claims...");

  // Claim 1: Arun M claiming the Laptop (Screen 10)
  await Claim.create({
    itemId: itemLaptop._id,
    claimantId: studentArun._id,
    descriptionProof:
      "Dell XPS 13 laptop with an Arch Linux sticker on the bottom and a small scratch on the hinge.",
    lossDateLocation: "Lost near seminar hall on 5th September around 3pm.",
    status: "pending",
    createdAt: new Date("2026-09-01T10:00:00Z"),
  });

  // Claim 2: Sidharth K also claiming the Laptop (Screen 8)
  await Claim.create({
    itemId: itemLaptop._id,
    claimantId: studentSidharth._id,
    descriptionProof:
      "Grey Dell laptop with dual boot Windows/Ubuntu and university Wi-Fi MAC address registered.",
    lossDateLocation: "Left on the seminar podium desk.",
    status: "pending",
    createdAt: new Date("2026-08-18T14:20:00Z"),
  });

  // Claim 3: Neha P claiming Wallet (Screen 10)
  await Claim.create({
    itemId: itemLostWallet._id,
    claimantId: studentNeha._id,
    descriptionProof: "Contains metro pass and student bus concession card.",
    lossDateLocation: "Canteen juice counter.",
    status: "pending",
    createdAt: new Date("2026-08-31T09:15:00Z"),
  });

  console.log(`Seeded ${await Claim.countDocuments()} claims.`);

  // 4. Seed Notifications (Matching Screen 9 badge: "3")
  console.log("Seeding notifications...");
  await Notification.create([
    {
      userId: studentSidharth._id,
      title: "Claim Received",
      message: "Your ownership claim for Laptop is currently under administrative review.",
      isRead: false,
      createdAt: new Date("2026-09-06T10:00:00Z"),
    },
    {
      userId: studentSidharth._id,
      title: "Item Status Update",
      message: "Your report for 'Water Bottle' has been marked as Resolved.",
      isRead: false,
      createdAt: new Date("2026-08-29T16:45:00Z"),
    },
    {
      userId: studentSidharth._id,
      title: "Campus Safety Notice",
      message: "All unclaimed items from August will be archived on Sept 30th.",
      isRead: false,
      createdAt: new Date("2026-08-25T09:00:00Z"),
    },
  ]);

  console.log(`Seeded ${await Notification.countDocuments()} notifications.`);

  // Ensure all model indexes are created in MongoDB
  console.log("Building indexes...");
  await User.syncIndexes();
  await Item.syncIndexes();
  await Claim.syncIndexes();
  await Notification.syncIndexes();
  console.log("Indexes built successfully.");

  await mongoose.disconnect();
  console.log("Seeding complete and disconnected cleanly.");
}

seed().catch((err) => {
  console.error("Seeding failed:", err);
  process.exit(1);
});
