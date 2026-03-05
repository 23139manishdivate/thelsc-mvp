---
description: Ultimate Master Guide for Migrating TheLSC from Render/Supabase to Azure
---

# 🚀 TheLSC Ultimate Migration Guide (Zero to Hero)

**From**: Render (Backend) + Supabase (DB)  
**To**: Azure App Service (Backend) + Azure PostgreSQL (DB)  
**Region**: Central India (Both services)
**Goal**: <100ms latency, 99.9% Uptime, 7.5 months runway ($0 DB cost).

---

## Phase 0: Pre-Migration Strategy & Prerequisites **(DONE)**

### 0.1 Cost Optimization (Triple Verified)

* **Database**: **$0.00/month**. Use "Azure Database for PostgreSQL Flexible Server" (B1ms Tier). Free for 12 months with Student Account. Does NOT use your $100 credits.
* **Backend**: **~$13.14/month**. Use "App Service Basic (B1)". Cheapest "Always On" plan in Central India. Consumes credits.
* **Redis**: **$0.00/month**. Use [Upstash](https://upstash.com) Free Tier. (Do NOT provision Azure Redis, it costs ~$16/mo).
* **Total Burn**: ~$13.14/month (~7.5 months runway).

### 0.2 Other Free Azure Services to Leverage

* **Azure Log Analytics** (5GB/month free): Centralized logging for your backend.
* **Azure Application Insights**: Performance monitoring (Free tier included).
* **Azure Key Vault**: Store secrets securely (Free tier included).
* **Azure Static Web Apps**: Free hosting for frontend (Alternative to Vercel, but we stick with Vercel for now).

### 0.3 Prerequisites Checklist **(DONE)**

1. **Azure Student Account** Active.
2. **Azure CLI** Installed (`brew install azure-cli`).
3. **PostgreSQL Tools** Installed (`brew install libpq`).
4. **Upstash Account** Created (for Redis).

---

## 🛠️ Phase 1: Database Setup (The Foundation) **(DONE)**

We create the database *first* so we have a destination for your data.

### 1.1 Create Resource Group **(DONE)**

Open your terminal and login:

```bash
az login
az group create --name thelsc-rg --location centralindia
```

### 1.2 Create PostgreSQL Server (Free Tier) **(DONE)**

This `B1ms` tier is free for 12 months on student accounts.

```bash
# This takes ~5-10 minutes. Go grab a coffee.
az postgres flexible-server create \
  --resource-group thelsc-rg \
  --name thelsc-db-production \
  --location centralindia \
  --admin-user thelscadmin \
  --admin-password "REPLACE_WITH_STRONG_PASSWORD" \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --storage-size 32 \
  --version 16
```

* **Action**: Save the `admin-password` somewhere safe.

### 1.3 Allow Access (Firewall) **(DONE)**

Allow your local machine (for migration) and Azure services (for backend).

```bash
# Allow your IP
az postgres flexible-server firewall-rule create \
  --resource-group thelsc-rg \
  --name thelsc-db-production \
  --rule-name AllowMyIP \
  --start-ip-address [YOUR_CURRENT_IP] \
  --end-ip-address [YOUR_CURRENT_IP]

# Allow Azure Internal
az postgres flexible-server firewall-rule create \
  --resource-group thelsc-rg \
  --name thelsc-db-production \
  --rule-name AllowAzureServices \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 0.0.0.0
```

### 1.4 Construct Connection String

Your new connection string is:
`postgres://thelscadmin:[PASSWORD]@thelsc-db-production.postgres.database.azure.com:5432/postgres?sslmode=require`

---

## 📦 Phase 2: Data Migration (Supabase -> Azure) **(DONE)**

### 2.1 Export from Supabase **(DONE)**

Get your Supabase connection string from settings (Session Mode, port 5432).

```bash
pg_dump "postgres://postgres:[YOUR_SUPABASE_PASSWORD]@db.[YOUR_PROJECT].supabase.co:5432/postgres" \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --quote-all-identifiers \
  --file=thelsc_backup.sql
```

### 2.2 Import to Azure **(DONE)**

```bash
# If it asks for password repeatedly, establish env var first
export PGPASSWORD="YOUR_AZURE_DB_PASSWORD"

psql "postgres://thelscadmin@thelsc-db-production.postgres.database.azure.com:5432/postgres?sslmode=require" \
  --file=thelsc_backup.sql
```

### 2.3 Verify Data **(DONE)**

Check row counts to ensure data integrity.

```bash
psql "postgres://thelscadmin@thelsc-db-production.postgres.database.azure.com:5432/postgres?sslmode=require" \
  -c "SELECT count(*) FROM vendors;"
```

---

## ⚡ Phase 3: Redis Setup (Upstash) **(DONE)**

Since you confirmed Redis isn't set up, we do it now.

1. Go to [console.upstash.com](https://console.upstash.com).
2. Create Database -> Name: `thelsc-redis`.
3. Region: **AWS Mumbai (ap-south-1)** (Closest to Azure Central India).
4. Copy the **UPSTASH_REDIS_REST_URL** and **UPSTASH_REDIS_REST_TOKEN**.
5. Also copy the standard `redis://` connection string.

---

## ☁️ Phase 4: Backend Setup (Azure App Service) **(DONE)**

### 4.1 Create Hosting Plan **(DONE)**

```bash
az appservice plan create \
  --resource-group thelsc-rg \
  --name thelsc-plan \
  --location centralindia \
  --sku B1 \
  --is-linux
```

### 4.2 Create Web App **(DONE)**

```bash
az webapp create \
  --resource-group thelsc-rg \
  --plan thelsc-plan \
  --name thelsc-backend-api \
  --runtime "PYTHON:3.11"
```

### 4.3 Configure Secrets (Env Vars) **(DONE)**

This links your backend to the new Database and Redis.

```bash
az webapp config appsettings set \
  --resource-group thelsc-rg \
  --name thelsc-backend-api \
  --settings \
    ENVIRONMENT="production" \
    DATABASE_URL="postgres://thelscadmin:[PASSWORD]@thelsc-db-production.postgres.database.azure.com:5432/postgres?sslmode=require" \
    REDIS_URL="[YOUR_UPSTASH_REDIS_URL]" \
    ALLOWED_ORIGINS="https://thelsc.vercel.app,http://localhost:3000" \
    SECRET_KEY="[YOUR_FASTAPI_SECRET_KEY]" \
    CLERK_SECRET_KEY="[YOUR_CLERK_SECRET_KEY]" \
    CLERK_PUBLISHABLE_KEY="[YOUR_CLERK_PUB_KEY]" \
    CLERK_JWKS_URL="https://api.clerk.com/v1/jwks" \
    VAPID_PRIVATE_KEY="[YOUR_VAPID_KEY]" \
    VAPID_MAILTO="mailto:admin@thelsc.in"
```

### 4.4 Set Startup Command **(DONE)**

```bash
az webapp config set \
  --resource-group thelsc-rg \
  --name thelsc-backend-api \
  --startup-file "uvicorn src.core.server:app --host 0.0.0.0 --port 8000"
```

### 4.5 Deploy (GitHub Actions) **(Pending CI/CD)**

*Current Status*: Manually Deployed via Zip (`az webapp deployment source config-zip`).

---

## 🔗 Phase 5: Post-Migration Wiring **(DONE)**

### 5.1 Update Clerk Webhooks **(DONE)**

1. Clerk Dashboard -> Webhooks.
2. Update URL to: `https://thelsc-backend-api.azurewebsites.net/api/v1/webhooks/clerk`

### 5.2 Update Vercel (Frontend) **(DONE)**

1. Vercel Dashboard -> Settings -> Environment Variables.
2. Update `NEXT_PUBLIC_API_URL` to: `https://thelsc-backend-api.azurewebsites.net`
3. **Redeploy** frontend.

---

## 🧹 Phase 6: Final Verification & Cleanup **(DONE)**

1. **Test**: Open your website. Login. Place an order. Check if it appears in the DB.
2. **Monitor**: Keep Render active for 24-48 hours.
3. **Shutdown**:
    * Suspend Render Service.
    * Pause Supabase Project.

---

## 🚀 Phase 7: Next Steps (CI/CD Pipeline)

Since you are currently deploying manually via Zip, the next critical step is automation.

### 7.1 GitHub Actions Setup

We will create a `.github/workflows/deploy.yml` file to auto-deploy your backend whenever you push code.

**What we need:**

1. **Azure Publish Profile**: Downloaded from the Azure Portal.
2. **GitHub Secrets**: Storing that profile safely in your repo.
