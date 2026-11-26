# ---------- 1. deps ----------
    FROM node:22-alpine AS deps
    RUN apk add --no-cache libc6-compat
    WORKDIR /app
    
    COPY package.json package-lock.json* ./
    RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi
    
    # ---------- 2. builder ----------
    FROM node:22-alpine AS builder
    WORKDIR /app
    COPY --from=deps /app/node_modules ./node_modules
    COPY . .
    ARG APP_URL
    ENV APP_URL=${APP_URL}
    
    # Build-time env values (overridden at runtime by the container env)
    ENV NEXT_TELEMETRY_DISABLED=1
    RUN npm run build
    
    # ---------- 3. runner ----------
    FROM node:22-alpine AS runner
    WORKDIR /app
    
    ENV NODE_ENV=production
    ENV NEXT_TELEMETRY_DISABLED=1
    ENV PORT=3099
    ENV HOSTNAME=0.0.0.0
    
    RUN addgroup --system --gid 1001 nodejs \
     && adduser  --system --uid 1001 nextjs
    
    # Static assets, standalone server bundle, and public files
    COPY --from=builder /app/public       ./public
    COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
    COPY --from=builder --chown=nextjs:nodejs /app/.next/static     ./.next/static
    
    # Include the CLI and dependencies for one-shot migration and seed jobs.
    COPY --from=builder /app/db             ./db
    COPY --from=builder /app/scripts        ./scripts
    COPY --from=builder /app/node_modules/tsx ./node_modules/tsx
    COPY --from=builder /app/node_modules/tsx/node_modules/esbuild ./node_modules/tsx/node_modules/esbuild
    COPY --from=builder /app/node_modules/tsx/node_modules/@esbuild ./node_modules/tsx/node_modules/@esbuild
    COPY --from=builder /app/node_modules/dotenv ./node_modules/dotenv
    RUN mkdir -p ./node_modules/.bin \
     && ln -s ../tsx/dist/cli.mjs ./node_modules/.bin/tsx
    
    USER nextjs
    EXPOSE 3099
    
    # Container health check — verifies DB, migrations, extensions, and secrets via /api/health
    HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
      CMD wget -qO- http://127.0.0.1:3099/api/health >/dev/null 2>&1 || exit 1
    
    CMD ["node", "server.js"]