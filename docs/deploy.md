# Deploying GraphForge

Two deployables, two subdomains (DNS managed in **Vercel**, since `xodjayev.uz` uses Vercel nameservers):

| Domain | What | Where |
|---|---|---|
| `graph.xodjayev.uz` | Next.js frontend | Vercel |
| `graphapi.xodjayev.uz` | NestJS API + WebSocket collab | your GCP VM |

---

## A. Fix the Vercel build (frontend)

The build failed because Vercel ran `next build` in `apps/web` without first building the workspace packages (`@graphforge/*`), whose `exports` point to `dist/`. Fixed by a Turborepo-aware build command in **`apps/web/vercel.json`** (already committed):

```json
{
  "installCommand": "cd ../.. && pnpm install --no-frozen-lockfile",
  "buildCommand": "cd ../.. && pnpm exec turbo run build --filter=@graphforge/web"
}
```

**In the Vercel project settings:**
1. **Root Directory** → `apps/web`.
2. **Framework Preset** → Next.js (auto). Leave Build/Install commands to the `vercel.json` above (do not override in the UI, or clear the UI overrides).
3. **Environment Variables** (Production + Preview) — these are inlined at build time, so set them **before** redeploying:
   - `NEXT_PUBLIC_API_URL = https://graphapi.xodjayev.uz`
   - `NEXT_PUBLIC_WS_URL  = wss://graphapi.xodjayev.uz`
4. **Redeploy.**

> If it still fails, paste the Vercel build log — the next most common cause is the Prisma postinstall; if so add env var `PRISMA_SKIP_POSTINSTALL_GENERATE=true` in Vercel (the frontend never needs the Prisma client).

---

## B. Point `graphapi` at the VM (Vercel DNS)

In the Vercel dashboard → **Domains → `xodjayev.uz` → DNS Records**, add:

```
Type: A     Name: graphapi     Value: <YOUR_GCP_VM_PUBLIC_IP>     TTL: 60
```

(Vercel keeps managing `graph` / apex automatically; this A record sends only `graphapi` to your VM.)

Open the VM firewall for **80** and **443** only (keep **4000** private — nginx reaches it on `127.0.0.1`).

---

## C. Deploy the API on the GCP VM

Recommended VM: **`e2-medium`** (2 vCPU, 4 GB), **Ubuntu 24.04 LTS**.

```bash
# 1) Toolchain
sudo apt update && sudo apt install -y nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
sudo corepack enable && corepack prepare pnpm@11.2.2 --activate

# 2) Get the code (clone your repo)
sudo mkdir -p /opt/graphforge && sudo chown "$USER" /opt/graphforge
git clone <YOUR_REPO_URL> /opt/graphforge
cd /opt/graphforge && pnpm install

# 3) API env — /opt/graphforge/apps/api/.env  (NEVER commit this)
cat > apps/api/.env <<'EOF'
NODE_ENV=production
API_PORT=4000
CORS_ORIGINS=https://graph.xodjayev.uz
DATABASE_URL=file:./prod.db          # SQLite (quickest). For Postgres see section D.
JWT_ACCESS_SECRET=<openssl rand -base64 48>
JWT_REFRESH_SECRET=<openssl rand -base64 48>
SHARE_TOKEN_SECRET=<openssl rand -base64 48>
JWT_ACCESS_TTL=900
JWT_REFRESH_TTL=1209600
EOF
# (NODE_ENV=production will REFUSE to boot if any secret still starts with "dev-".)

# 4) DB + build + run
pnpm --filter @graphforge/api prisma:generate
pnpm --filter @graphforge/api prisma:push
pnpm build
sudo cp deploy/graphforge-api.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now graphforge-api
curl -s http://127.0.0.1:4000/health     # -> {"status":"ok",...}

# 5) nginx + TLS
sudo cp deploy/nginx/graphapi.xodjayev.uz.conf /etc/nginx/sites-available/graphapi.xodjayev.uz
sudo ln -s /etc/nginx/sites-available/graphapi.xodjayev.uz /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d graphapi.xodjayev.uz     # adds 443 + wss, auto-renews
```

Verify: `https://graphapi.xodjayev.uz/health` returns `{"status":"ok"}`.

---

## D. PostgreSQL (recommended for production)

Instead of SQLite in step C:

```bash
sudo apt install -y postgresql
sudo -u postgres psql -c "CREATE USER graphforge WITH PASSWORD 'strong-pass';"
sudo -u postgres psql -c "CREATE DATABASE graphforge OWNER graphforge;"
# In apps/api/.env:
#   DATABASE_URL=postgresql://graphforge:strong-pass@localhost:5432/graphforge?schema=public
pnpm --filter @graphforge/api prisma:generate:prod   # uses prisma/schema.postgres.prisma
pnpm --filter @graphforge/api prisma:push:prod
sudo systemctl restart graphforge-api
```

The dev SQLite schema and the prod Postgres schema hold identical models; only the datasource `provider` differs.

---

## Update flow

- **Frontend:** push to the connected branch → Vercel redeploys.
- **Backend:** `cd /opt/graphforge && git pull && pnpm install && pnpm build && sudo systemctl restart graphforge-api`.
