# Stage 1: Base image with shared dependencies and Alpine libc compatibility
FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Stage 2: Install dependencies based on the package-lock.json
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# Stage 3: Build the application with Next.js standalone output
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Ensure public directory exists for static asset copying even if empty
RUN mkdir -p /app/public

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Provide build-time non-sensitive placeholders for typecheck/prerender validation if needed
ENV MONGODB_URI=mongodb://localhost:27017/build-placeholder
ENV SESSION_SECRET=build_time_dummy_secret_at_least_32_characters_long

RUN npm run build

# Stage 4: Production runner image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Create non-root system user and group for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Pre-create secure uploads storage tree with non-root ownership
# SECURE_STORAGE_PATH points to /app/storage/secure-uploads
RUN mkdir -p /app/storage/secure-uploads/items /app/storage/secure-uploads/claims && \
    chown -R nextjs:nodejs /app/storage && \
    chmod -R 750 /app/storage

# Copy public directory and standalone build artifacts
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

# Healthcheck to verify the server responds on port 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/auth/me || exit 1

CMD ["node", "server.js"]
