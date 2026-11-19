# Foundit — College Lost & Found

A web application that helps college communities report, browse, and recover lost belongings through a structured lost-and-found workflow.

<p align="center">
  <a href="https://foundit.foundit-app.workers.dev/"><strong>🚀 Live Demo</strong></a>
</p>

## Overview

Foundit is built for campus environments where students can report lost or found items, browse available listings, and submit claims to recover belongings. Administrators have a separate workflow to review claims and manage item resolution.

**Live application:** https://foundit.foundit-app.workers.dev/

## Features

- **Browse items** — view available lost-and-found listings.
- **Report items** — dedicated flows for reporting lost and found belongings.
- **Submit claims** — students can submit claims for items they believe belong to them.
- **Activity and profile** — pages for user activity and profile information.
- **Admin dashboard** — administrators can review claims and manage the recovery process.
- **Claim review** — separate pending, approved, and rejected claim states.
- **Privacy-focused media handling** — original item photos are restricted to authorized administrators; student-facing views use neutral category icons.
- **Private claim evidence** — optional claim evidence is restricted to the permitted claimant and administrators.

## Screens / Application Areas

| Area | Route |
| --- | --- |
| Home | `/` |
| Browse items | `/browse` |
| Report a lost item | `/report/lost` |
| Report a found item | `/report/found` |
| Item details | `/items/[id]` |
| Submit a claim | `/items/[id]/claim` |
| Activity | `/activity` |
| Profile | `/profile` |
| Admin dashboard | `/admin` |
| Admin claim review | `/admin/claims/[id]` |

## Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript
- **UI:** React 18, Tailwind CSS, Lucide React
- **Database:** MongoDB with Mongoose
- **Authentication / sessions:** signed sessions with `jose`
- **Deployment tooling:** OpenNext for Cloudflare Workers

## Security and Privacy

Foundit is designed with privacy controls around item photos and claim evidence:

- Original item photos are stored outside the public web directory and served through authorized server routes.
- Students do not receive original item photos or their direct storage URLs.
- Claim evidence is accessible only to administrators and the permitted claimant.
- Ownership-verification answers are not sent to the browser.
- Item status and claim status are tracked separately.
- Claim approval uses a MongoDB transaction to update the selected claim, competing claims, and item status atomically. A MongoDB replica set is required for transaction support.

## Run Locally

### Requirements

- Node.js 18 or later (the project was tested with Node.js 20.19.4)
- MongoDB 6 or later, configured as a replica set for transaction support

### 1. Clone the repository

```bash
git clone https://github.com/karthikmudappilakkil/Foundit.git
cd Foundit
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy the example file:

```bash
cp .env.example .env.local
```

Update the values in `.env.local` for your local environment. Generate a unique session secret:

```bash
openssl rand -base64 32
```

Use the generated value for `SESSION_SECRET`. Never commit `.env.local` or share real credentials.

### 4. Configure MongoDB

MongoDB transactions require a replica set. For a local single-node setup, the repository includes a setup script:

```bash
./scripts/setup-replica-set.sh
```

### 5. Seed the database

```bash
npm run seed
```

The seed script creates sample users, items, claims, and notifications for local development.

### 6. Start the development server

```bash
npm run dev
```

Open http://localhost:3000.

## Quality Checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Deployment

The project includes Cloudflare Workers build and deployment scripts:

```bash
npm run build:worker
npm run preview:worker
npm run deploy:worker
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for deployment architecture, environment variables, storage configuration, and production setup.

## Project Structure

```text
app/          Next.js routes and pages
components/   Reusable UI components
lib/          Application utilities and server-side logic
models/       MongoDB/Mongoose models
scripts/      Database setup, seeding, and verification scripts
storage/      Private application storage
```

## Author

**Karthik M P**

- GitHub: [@karthikmudappilakkil](https://github.com/karthikmudappilakkil)
- Project: [Foundit](https://github.com/karthikmudappilakkil/Foundit)
- Live Demo: [foundit.foundit-app.workers.dev](https://foundit.foundit-app.workers.dev/)

---

If you find a problem or have a suggestion, feel free to open an issue in this repository.
