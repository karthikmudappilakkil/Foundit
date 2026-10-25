import { connectToDatabase } from "../lib/db/mongodb";
import { User } from "../models/User";

async function listUsers() {
  await connectToDatabase();
  const users = await User.find({}).lean();
  console.log("Users in DB count:", users.length);
  console.log("Users:", users.map((u: any) => ({ id: u._id.toString(), email: u.email, role: u.role, name: u.name })));
  process.exit(0);
}

listUsers().catch((err) => {
  console.error(err);
  process.exit(1);
});
