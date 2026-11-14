# Foundit — College Lost & Found Web Application

A college lost-and-found web application built with Next.js 14 (App Router), TypeScript, Tailwind CSS, and MongoDB (Mongoose), designed strictly according to `UiReference/design.png` and `AGENTS.md`.

---

## Architecture & Security Invariants

1. **Visual Fidelity**: Faithful recreation of `UiReference/design.png` with clean white backgrounds, deep navy typography, bright blue primary actions, neutral category icons, and mobile-first bottom navigation.
2. **Student Privacy**: Students never receive original item photos or direct URLs. Neutral category SVG icons are rendered instead.
3. **Admin Photo Access**: Original item photos are stored outside `public/` in private storage (`storage/secure-uploads/items/`) and are accessible strictly to authorized administrators via server-enforced authorization.
4. **Claim Evidence Privacy**: Optional pre-loss photos uploaded as evidence are stored in `storage/secure-uploads/claims/` and are accessible solely to administrators and the permitted claimant. Verification answers are never sent to the browser.
5. **Separate Statuses**: Item status (`active` | `resolved`) is kept distinct from Claim status (`pending` | `approved` | `rejected`). Approving a claim transitions the item to `resolved`, marks the chosen claim as `approved`, and rejects competing pending claims for that same item.
6. **MongoDB Multi-Document Transactions**: Claim approval is executed within a MongoDB transaction on a replica set (`rs0`) to guarantee all-or-nothing atomicity and prevent concurrent double-approvals. If transactions are unsupported, the system fails safely rather than partially updating documents.
7. **Server-Side Session Security**: Sessions are cryptographically signed with `jose`, stored in `HttpOnly`, `SameSite: 'lax'`, and `Secure` (in production) cookies. The client cannot forge roles or permissions.

---

## Getting Started

### 1. Prerequisites
- **Node.js**: v18+ (tested on v20.19.4)
- **MongoDB**: v6.0+ (tested on v7.0.22) with a replica set enabled for transaction support.

### 2. Configure Local MongoDB Replica Set (Required for Transactions)
MongoDB multi-document transactions require a replica set. To configure a single-node replica set (`rs0`) on macOS Homebrew MongoDB:

```bash
# Automated setup:
./scripts/setup-replica-set.sh
```

Or manually:
1. Edit `/opt/homebrew/etc/mongod.conf` and append:
   ```yaml
   replication:
     replSetName: "rs0"
   ```
2. Restart MongoDB: `brew services restart mongodb-community@7.0`
3. Initialize the replica set: `mongosh --eval "rs.initiate()"`

### 3. Environment Setup
Copy the environment template and verify your connection string:
```bash
cp .env.example .env.local
```

After copying the template, set a local MongoDB connection string and generate a unique session secret. Do not reuse a sample or commit your `.env.local` file.

Generate a secret with:
```bash
openssl rand -base64 32
```

Set the generated value as `SESSION_SECRET` in `.env.local`. Keep the other environment variables from `.env.example` and update their placeholder values as needed.

### 4. Install Dependencies & Seed Database
```bash
npm install
npm run seed
```

The seed script creates initial users, campus items, sample claims, and notifications matching `UiReference/design.png`:
- **Student**: `sidharth.k@college.ac.in` (`Sidharth K`, 2nd Year CSE)
- **Admin**: `admin@college.ac.in` (`Campus Security Admin`)
- **Competing Claimants**: `neha.p@college.ac.in`, `arun.m@college.ac.in`

### 5. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the Phase 1 Foundation dashboard.

### 6. Run Quality Checks
```bash
npm run typecheck  # TypeScript compiler check
npm run lint       # Next.js ESLint check
```
