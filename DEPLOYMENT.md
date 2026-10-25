# Foundit — Production Deployment Guide

This guide describes how to deploy Foundit on a Linux VPS using Docker, Docker Compose, and Caddy reverse proxy with automatic Let's Encrypt HTTPS and persistent private storage.

---

## 1. Architecture & Privacy Design

```
                     Internet (Port 80 / 443)
                                │
                                ▼
         ┌──────────────────────────────────────────────┐
         │             Caddy Reverse Proxy              │
         │  • Automatic TLS / HTTPS (Let's Encrypt)     │
         │  • Security headers (HSTS, CSP, nosniff)     │
         │  • Strictly reverse-proxies to Next.js       │
         │  • NO static access to private storage       │
         └──────────────────────┬───────────────────────┘
                                │ Internal Bridge Network
                                ▼
         ┌──────────────────────────────────────────────┐
         │           Foundit Next.js Standalone         │
         │  • Node 20 Alpine (Non-root user: nextjs)    │
         │  • Port 3000 (Internal only)                 │
         │  • Authorizes all private media requests     │
         │  • Enforces enrollment verification          │
         └──────────────┬────────────────────────┬──────┘
                        │                        │
       Private Media Read/Write            Mongoose / TLS
                        │                        │
                        ▼                        ▼
         ┌────────────────────────┐    ┌────────────────────────┐
         │ Persistent Host Volume │    │     MongoDB Atlas      │
         │ ./storage/secure-      │    │    Managed Cluster     │
         │ uploads/               │    │  (Replica Set / M0+)   │
         │  ├── items/            │    └────────────────────────┘
         │  └── claims/           │
         └────────────────────────┘
```

### Private Storage Invariants
- **No Direct Web Access**: The private storage directory (`./storage/secure-uploads`) is **never** exposed as a static directory by Caddy or Next.js.
- **Controlled Media Streaming**: All found item photos and claim evidence are accessed exclusively through authenticated server routes:
  - Item photos: `GET /api/media/items/:id/photo` (Strictly administrator access only; students never receive original item photos).
  - Claim evidence: `GET /api/media/claims/:id/evidence` (Strictly permitted claimant or administrator access).
- **Disk Persistence**: Files are written to `./storage/secure-uploads` outside the container filesystem. Uploads survive container recreation, upgrades, and restarts.
- **Random UUID Keys**: Files are stored with random UUID filenames (`crypto.randomUUID() + extension`). Client-supplied filenames are never used or preserved on disk.
- **Magic Bytes Validation**: All uploads are verified by inspecting binary file signatures (JPEG, PNG, WebP) to prevent MIME-type spoofing.

---

## 2. Production Environment Variables Reference

Create a `.env` file on your production host in the project root directory. **Never commit `.env` to source control.**

| Variable | Required | Default / Example | Purpose |
| :--- | :---: | :--- | :--- |
| `DOMAIN` | **Yes** | `foundit.yourcollege.edu` | The public domain pointing to your server. Caddy uses this for automatic TLS. |
| `NEXT_PUBLIC_APP_URL` | **Yes** | `https://foundit.yourcollege.edu` | Canonical URL used for OAuth redirects and links. Must match `https://${DOMAIN}`. |
| `MONGODB_URI` | **Yes** | `mongodb+srv://user:pass@cluster.mongodb.net/foundit?retryWrites=true&w=majority` | Connection string to a MongoDB replica set or MongoDB Atlas cluster. |
| `SESSION_SECRET` | **Yes** | *(Generate 32+ character random secret)* | Cryptographic key used to sign session JWTs and OAuth cookies (`HS256`). |
| `GOOGLE_CLIENT_ID` | **Yes** | *(Web Client ID string)* | Google OAuth 2.0 Web Client ID from Google Cloud Console. |
| `GOOGLE_CLIENT_SECRET` | **Yes** | *(Web Client Secret string)* | Google OAuth 2.0 Client Secret from Google Cloud Console. |
| `ADMIN_EMAILS` | **Yes** | `admin@college.ac.in,staff@college.ac.in` | Comma-separated list of campus staff emails granted administrator privileges. |
| `ALLOWED_EMAIL_DOMAINS` | No | *(Empty)* | Optional comma-separated email domains (e.g., `college.ac.in`). Leave empty to allow both personal Gmail and campus Google accounts with physical ID verification. |
| `SECURE_STORAGE_PATH` | No | `/app/storage/secure-uploads` | Container storage path. Pre-configured in `docker-compose.yml`. |
| `NODE_ENV` | No | `production` | Pre-configured in `docker-compose.yml`. Forces demo authentication OFF. |

### Generating a Secure Session Secret
Run this command on your terminal to generate a secure 32-byte secret:
```bash
openssl rand -base64 32
```

### Google Cloud Console OAuth Setup
1. Open [Google Cloud Console](https://console.cloud.google.com/) -> **APIs & Services** -> **Credentials**.
2. Create or edit an **OAuth 2.0 Client ID** (Application type: *Web application*).
3. Under **Authorized JavaScript origins**, add:
   ```
   https://foundit.yourcollege.edu
   ```
4. Under **Authorized redirect URIs**, add:
   ```
   https://foundit.yourcollege.edu/api/auth/google/callback
   ```
5. Copy the Client ID and Client Secret into your production `.env`.

---

## 3. Host Prerequisites & Initial Setup

### Minimum Server Requirements
- **OS**: Any modern Linux distribution (Ubuntu 22.04/24.04 LTS, Debian 12, Rocky Linux 9, etc.).
- **Hardware**: 1 vCPU, 1 GB - 2 GB RAM, 10 GB+ SSD.
- **Ports**: Inbound traffic on ports `80` (HTTP) and `443` (HTTPS/TLS) must be open in your VPS firewall / security group.
- **DNS**: An `A` or `AAAA` record pointing your domain (e.g. `foundit.yourcollege.edu`) to the VPS public IP.

### Install Docker & Docker Compose
On Ubuntu / Debian:
```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch="$(dpkg --print-architecture)" signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  "$(. /etc/os-release && echo "$VERSION_CODENAME")" stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

### Host Directory & Permission Setup
The application container runs as non-root user `nextjs` (UID: `1001`, GID: `1001`). Create the storage directory on the host and assign correct ownership:
```bash
# From the project directory:
mkdir -p storage/secure-uploads/items storage/secure-uploads/claims
sudo chown -R 1001:1001 storage/secure-uploads
sudo chmod -R 750 storage/secure-uploads
```

---

## 4. Step-by-Step Deployment Instructions

### Step 1: Copy Deployment Files
Place the repository files on your server (e.g., at `/opt/foundit`):
```bash
cd /opt/foundit
```

### Step 2: Configure Environment Variables
Create the production `.env` file:
```bash
cp .env.example .env
nano .env
```
Fill in all required values (`DOMAIN`, `NEXT_PUBLIC_APP_URL`, `MONGODB_URI`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`).

### Step 2.5: Run Preflight Environment Validation
Before building or starting containers, run the preflight environment validator to verify configuration syntax, secret entropy, HTTPS requirements, and callback route derivation:
```bash
npm run verify:deployment -- .env
```
The validator performs deep syntax checks, ensures secret lengths and formats meet security standards, derives the exact Google OAuth redirect URI needed for Google Cloud Console, and redacts all secrets and credentials from terminal output. Only proceed once the validator reports `RESULT: PASSED`.

### Step 2.6: Run Read-Only Database Readiness Verification
Verify that the configured production MongoDB database is reachable, supports multi-document ACID transactions (active replica set), and possesses the required partial unique claim indexes:
```bash
npm run verify:database -- .env
```
This check is strictly read-only: it performs zero database writes, reads no user or claim documents, and alters no indexes. It inspects server deployment metadata (confirming replica set `setName`) and verifies that `unique_active_claim_per_claimant_item` and `unique_approved_claim_per_item` indexes exist with their required partial filter expressions.

### Step 3: Build the Docker Image
```bash
docker compose build --no-cache
```

### Step 4: Start Services
```bash
docker compose up -d
```

### Step 5: Verify Running Services
Check container status:
```bash
docker compose ps
```
Both `foundit-app` and `foundit-proxy` should show as `running` (with `foundit-app` showing `healthy`).

View logs to ensure clean startup:
```bash
# Application logs
docker compose logs -f foundit

# Reverse proxy & TLS certificate logs
docker compose logs -f caddy
```

---

## 5. Lifecycle Management

### Viewing Service Logs
```bash
# Follow all logs
docker compose logs -f

# Follow application logs only
docker compose logs -f foundit
```

### Stopping Services
```bash
# Stop containers gracefully
docker compose down
```

### Restarting Services
```bash
docker compose restart
```

### Updating to a New Version
When code updates are pushed:
```bash
# 1. Pull latest changes
git pull origin main

# 2. Rebuild the application image
docker compose build foundit

# 3. Recreate the application container without downtime to proxy
docker compose up -d --no-deps foundit
```
*Note: Your uploads in `./storage/secure-uploads` and SSL certificates in the `foundit_caddy_data` volume remain completely intact.*

---

## 6. Backup & Disaster Recovery

### Backing Up Private Uploads
To create a timestamped compressed backup of all item photos and claim evidence:
```bash
BACKUP_DIR="/var/backups/foundit"
mkdir -p "$BACKUP_DIR"
tar -czvf "$BACKUP_DIR/uploads-$(date +%Y%m%d_%H%M%S).tar.gz" storage/secure-uploads
```

### Restoring Private Uploads
```bash
# 1. Stop the application
docker compose stop foundit

# 2. Extract backup archive
tar -xzvf /var/backups/foundit/uploads-YYYYMMDD_HHMMSS.tar.gz -C ./

# 3. Ensure permissions are set for container user (1001:1001)
sudo chown -R 1001:1001 storage/secure-uploads
sudo chmod -R 750 storage/secure-uploads

# 4. Restart the application
docker compose start foundit
```

### MongoDB Database Backups
- **MongoDB Atlas**: Automated continuous backups and daily snapshots are configured directly in the Atlas Console (**Cluster** -> **Backup**).
- **Manual Dump**:
  ```bash
  mongodump --uri="$MONGODB_URI" --archive="foundit-db-$(date +%Y%m%d_%H%M%S).gz" --gzip
  ```

---

## 7. Security & Privacy Verification

Run through these verification checks after deployment:

1. **HTTPS Enforcement**:
   Visiting `http://<your-domain>` must automatically redirect to `https://<your-domain>`.
2. **Demo Auth Disabled**:
   Verify that demo login cards are absent on the `/login` page and that POST requests to `/api/auth/demo-login` return `403 Forbidden`.
3. **Private Storage Protection**:
   Attempting to access `https://<your-domain>/storage/secure-uploads/...` must return `404 Not Found`. Caddy does not route or expose this path.
4. **Media Authorization**:
   - `GET /api/media/items/<item-id>/photo` without an admin session must return `403 Forbidden`.
   - `GET /api/media/claims/<claim-id>/evidence` without a session belonging to the claimant or admin must return `401 Unauthorized` or `403 Forbidden`.
5. **Component Showcase Protection**:
   Visiting `/dev/components` in production must return a `404 Not Found` page.

---

## 8. Troubleshooting

### Problem: Upload fails with permission denied (`EACCES`)
- **Cause**: The host directory `./storage/secure-uploads` is owned by `root` or another user, preventing the container user (`nextjs`, UID 1001) from writing.
- **Fix**:
  ```bash
  sudo chown -R 1001:1001 storage/secure-uploads
  sudo chmod -R 750 storage/secure-uploads
  ```

### Problem: Caddy cannot obtain SSL certificate
- **Causes**:
  1. Port `80` or `443` is blocked by a VPS firewall (`ufw`, `iptables`, or cloud security group).
  2. DNS `A` record has not propagated yet or points to the wrong IP address.
  3. Let's Encrypt rate limits exceeded.
- **Fix**:
  - Run `sudo ufw allow 80/tcp && sudo ufw allow 443/tcp`.
  - Verify DNS resolution: `dig +short yourdomain.com`.
  - Check Caddy logs: `docker compose logs caddy`.

### Problem: MongoDB connection timeout or authentication error
- **Cause**: VPS public IP is not in the MongoDB Atlas IP Access List.
- **Fix**:
  - Log in to [MongoDB Atlas](https://cloud.mongodb.com/).
  - Navigate to **Security** -> **Network Access**.
  - Add your VPS public static IP address (or `0.0.0.0/0` with strong database user credentials).

### Problem: Google OAuth redirect mismatch error
- **Cause**: `NEXT_PUBLIC_APP_URL` in `.env` does not match the scheme/domain, or the redirect URI is not registered in Google Cloud Console.
- **Fix**:
  - Ensure `NEXT_PUBLIC_APP_URL=https://foundit.yourcollege.edu` (no trailing slash).
  - Ensure Google Cloud Console has `https://foundit.yourcollege.edu/api/auth/google/callback` in **Authorized redirect URIs**.

---

## 9. Cloudflare Workers & R2 Serverless Deployment Target

Foundit fully supports deployment to **Cloudflare Workers** using the **OpenNext adapter** (`@opennextjs/cloudflare`) and **Cloudflare R2** for private object storage.

### Cloudflare Architecture
```
                     Internet (HTTPS)
                            │
                            ▼
     ┌──────────────────────────────────────────────┐
     │           Cloudflare Edge Network            │
     │  • Free SSL / DDoS protection / Global CDN   │
     │  • Serves static assets from .open-next/     │
     │    assets via ASSETS binding                 │
     └──────────────────────┬───────────────────────┘
                            │
                            ▼
     ┌──────────────────────────────────────────────┐
     │          Cloudflare Worker (workerd)         │
     │  • OpenNext bundle (.open-next/worker.js)    │
     │  • Node.js compatibility (`nodejs_compat`)   │
     │  • Cross-request promise resolution enabled  │
     │  • Next.js App Router & Server API Routes    │
     │  • Google OAuth & Session Verification       │
     └──────────────┬────────────────────────┬──────┘
                    │                        │
       Private R2 Binding              TCP / TLS Sockets
                    │                        │
                    ▼                        ▼
     ┌────────────────────────┐    ┌────────────────────────┐
     │  Cloudflare R2 Bucket  │    │     MongoDB Atlas      │
     │ SECURE_UPLOADS_BUCKET  │    │    Managed Cluster     │
     │ (Private, Zero Public  │    │  (Replica Set / M0+)   │
     │  HTTP Access)          │    └────────────────────────┘
     └────────────────────────┘
```

### R2 Private Storage Invariants
- The R2 bucket is bound to the Worker as `SECURE_UPLOADS_BUCKET` and has **zero public access enabled**.
- Found-item photos and claim ownership evidence are never public. They are retrieved and streamed exclusively through authenticated Next.js endpoints:
  - `GET /api/media/items/[id]/photo` (Administrator only)
  - `GET /api/media/claims/[id]/evidence` (Claimant or Administrator only)
- During local development or Docker execution, the application automatically uses local filesystem storage (`./storage/secure-uploads`).

### Step-by-Step Cloudflare Deployment

#### 1. Create R2 Bucket
In the Cloudflare Dashboard or via Wrangler:
```bash
npx wrangler r2 bucket create foundit-secure-uploads
npx wrangler r2 bucket create foundit-secure-uploads-preview
```

#### 2. Configure Production Secrets
Set production credentials securely in Cloudflare using Wrangler:
```bash
npx wrangler secret put MONGODB_URI
npx wrangler secret put SESSION_SECRET
npx wrangler secret put NEXT_PUBLIC_APP_URL
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put ADMIN_EMAILS
# Optional:
npx wrangler secret put ALLOWED_EMAIL_DOMAINS
```

#### 3. Build Worker Bundle
```bash
npm run build:worker
```
This builds the Next.js app and bundles the server into `.open-next/worker.js` with static assets in `.open-next/assets`.

#### 4. Preview Locally with Workerd
Test the application locally inside Cloudflare's `workerd` runtime with local R2 simulation:
```bash
npm run preview:worker
```

#### 5. Deploy to Cloudflare Workers
Deploy the application to your Cloudflare account:
```bash
npm run deploy:worker
```

