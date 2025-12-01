# Deployment Guide - Tiffin Management System

## Critical Fixes Applied (2025-12-01)

### 1. **Authentication Issues Fixed**
- ✅ Fixed hardcoded `SECRET_KEY` in `vendor.py` router
- ✅ Centralized all auth configuration to use `app/config.py`
- ✅ All routers now use the same `SECRET_KEY` from environment variables

### 2. **Render Deployment Fixes**
- ✅ Added `/health` endpoint to prevent deployment timeouts
- ✅ Updated `render.yaml` with health check configuration
- ✅ Added missing environment variables for production

### 3. **CORS Configuration Enhanced**
- ✅ Improved CORS handling for production domains
- ✅ Added support for Vercel deployments
- ✅ Properly configured `allow_credentials` for JWT tokens

---

## Backend Deployment (Render)

### Prerequisites
- Render account
- PostgreSQL database (Supabase or Render PostgreSQL)

### Step-by-Step Instructions

#### 1. **Database Setup (Supabase)**
   - Go to [Supabase](https://supabase.com)
   - Create a new project
   - Wait for database to be ready
   - Go to Project Settings > Database
   - Copy the **Connection String** (URI mode)
   - It should look like: `postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres`
   - **IMPORTANT:** Add `?pgbouncer=true&statement_cache_size=0` to the end of the URL

   **Final Format:**
   ```
   postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true&statement_cache_size=0
   ```

#### 2. **Deploy to Render**
   - Go to [Render Dashboard](https://render.com)
   - Click "New +" → "Web Service"
   - Connect your GitHub repository
   - Select the `thelsc-mvp` repository
   - Render will auto-detect the `render.yaml` configuration
   
#### 3. **Configure Environment Variables**
   In Render dashboard, set these environment variables:
   
   | Key | Value | Notes |
   |-----|-------|-------|
   | `DATABASE_URL` | `postgresql://...` | Your Supabase connection string from step 1 |
   | `SECRET_KEY` | Auto-generated | Render will auto-generate this (or create your own 32+ char random string) |
   | `ALLOWED_ORIGINS` | `https://your-frontend.vercel.app,https://your-frontend-git-main.vercel.app` | Add all your Vercel domains (comma-separated) |
   | `PYTHON_VERSION` | `3.11.9` | Already set in render.yaml |

   **Example ALLOWED_ORIGINS:**
   ```
   https://thelsc-mvp.vercel.app,https://thelsc-mvp-git-main-your-username.vercel.app
   ```

#### 4. **Deploy**
   - Click "Deploy" or push to main branch
   - Wait for deployment to complete
   - Check logs for any errors
   - Once deployed, note your backend URL: `https://your-app-name.onrender.com`

#### 5. **Verify Deployment**
   Test these endpoints in your browser:
   - `https://your-app-name.onrender.com/` - Should return welcome message
   - `https://your-app-name.onrender.com/health` - Should return `{"status":"healthy"}`
   - `https://your-app-name.onrender.com/docs` - Should show API documentation

---

## Frontend Deployment (Vercel)

### Step-by-Step Instructions

#### 1. **Set Environment Variable Locally (for testing)**
   Create a `.env.local` file in the `frontend` directory:
   ```bash
   NEXT_PUBLIC_API_URL=https://your-backend-name.onrender.com
   ```

#### 2. **Deploy to Vercel**
   - Go to [Vercel Dashboard](https://vercel.com)
   - Click "Add New" → "Project"
   - Import your GitHub repository
   - Set Root Directory to: `frontend`
   - Click "Environment Variables"
   - Add:
     - Key: `NEXT_PUBLIC_API_URL`
     - Value: `https://your-backend-name.onrender.com` (your Render backend URL)
   - Click "Deploy"

#### 3. **Update Render CORS Settings**
   After Vercel deployment completes:
   - Note your Vercel URL (e.g., `https://thelsc-mvp.vercel.app`)
   - Go back to Render dashboard
   - Update `ALLOWED_ORIGINS` environment variable to include your Vercel URL
   - Example:
     ```
     https://thelsc-mvp.vercel.app,https://thelsc-mvp-git-main-your-username.vercel.app,http://localhost:3000
     ```
   - Redeploy the backend for changes to take effect

---

## Testing the Deployment

### Manual Testing Checklist

#### ✅ **1. Customer Registration**
- Go to your Vercel URL
- Navigate to "Customer Login"
- Click "Register"
- Fill in details:
  - Name
  - Email
  - Phone (10 digits)
  - Password (6+ characters)
- Submit
- **Expected:** Successful registration and auto-login

#### ✅ **2. Customer Login**
- Log out if logged in
- Navigate to "Customer Login"
- Enter registered email and password
- Submit
- **Expected:** Successful login, redirected to customer dashboard

#### ✅ **3. Vendor Registration**
- Log out if logged in
- Navigate to "Vendor Login" or click "Register as Vendor"
- Fill in vendor details
- Submit
- **Expected:** Successful registration and auto-login

#### ✅ **4. Vendor Login**
- Log out if logged in
- Navigate to "Vendor Login"
- Enter registered email and password
- Submit
- **Expected:** Successful login, redirected to vendor dashboard

#### ✅ **5. Order Management - Customer Side**
- Login as customer
- Set a default vendor
- Browse vendor menu
- Add items to cart
- Place an order
- View order in "My Orders"
- **Expected:** All operations work smoothly

#### ✅ **6. Order Management - Vendor Side**
- Login as vendor
- View today's orders
- Update order status
- Check billing/analytics
- **Expected:** All operations work smoothly

---

## Troubleshooting

### Issue: "Timed Out" on Render

**Cause:** Render's health check is failing

**Solution:**
1. Check that `/health` endpoint exists
2. Verify `healthCheckPath: /health` in `render.yaml`
3. Check Render logs for startup errors
4. Ensure database connection is working

### Issue: "CORS Error" in Browser Console

**Cause:** Backend not allowing requests from frontend domain

**Solution:**
1. Add your Vercel URL to `ALLOWED_ORIGINS` in Render
2. Format: `https://your-app.vercel.app` (no trailing slash)
3. Include both production and preview URLs
4. Redeploy backend after changing env vars

### Issue: "401 Unauthorized" after login

**Cause:** JWT token validation failing

**Possible Causes:**
1. Different `SECRET_KEY` between environments
2. Token not being sent in requests
3. Token expired

**Solution:**
1. Ensure `SECRET_KEY` is set in Render environment variables
2. Check browser localStorage for `access_token`
3. Check Network tab for Authorization header
4. Try logging in again to get fresh token

### Issue: "prepared statement does not exist"

**Cause:** pgbouncer incompatibility with prepared statements

**Solution:**
1. Add `?pgbouncer=true&statement_cache_size=0` to DATABASE_URL
2. This is already included in the guide above

### Issue: Frontend shows "Network Error"

**Cause:** Backend URL not configured or incorrect

**Solution:**
1. Verify `NEXT_PUBLIC_API_URL` in Vercel environment variables
2. Make sure it points to your Render backend URL
3. Redeploy frontend after changing env vars
4. Check that backend is actually running on Render

---

## Environment Variables Summary

### Backend (Render)
```env
DATABASE_URL=postgresql://user:pass@host:port/db?pgbouncer=true&statement_cache_size=0
SECRET_KEY=<auto-generated-or-your-secret-key>
ALLOWED_ORIGINS=https://your-app.vercel.app,http://localhost:3000
PYTHON_VERSION=3.11.9
```

### Frontend (Vercel)
```env
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com
```

---

## Security Notes

1. **Never commit `.env` files** - They're in `.gitignore`
2. **Use strong SECRET_KEY** - 32+ characters, random
3. **Use HTTPS in production** - Both Render and Vercel provide this
4. **Limit CORS origins** - Only add domains you control
5. **Rotate secrets periodically** - Update SECRET_KEY every few months

---

## Post-Deployment Checklist

- [ ] Backend health check returns 200
- [ ] Database tables created successfully
- [ ] Customer registration works
- [ ] Customer login works
- [ ] Vendor registration works
- [ ] Vendor login works
- [ ] Orders can be placed
- [ ] Orders can be viewed
- [ ] Order status can be updated
- [ ] CORS allows frontend requests
- [ ] JWT tokens are working
- [ ] All API endpoints returning expected responses

---

## Support

If you encounter issues not covered here:
1. Check Render logs: Dashboard > Logs
2. Check Vercel logs: Dashboard > Deployments > View Logs
3. Check browser console for frontend errors
4. Check Network tab for API request/response details

---

**Last Updated:** December 1, 2025
**Version:** 1.0.0
