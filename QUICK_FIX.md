# Quick Fix Steps for Render Deployment

## Immediate Actions Required

### 1. Update Environment Variables in Render

Go to your Render dashboard → Select your backend service → Environment tab

**Add/Update these variables:**

```
DATABASE_URL = postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres?pgbouncer=true&statement_cache_size=0

SECRET_KEY = [Auto-generate or create a strong random string]

ALLOWED_ORIGINS = https://your-frontend.vercel.app,http://localhost:3000
```

### 2. Manual Redeploy

After updating environment variables:
1. Go to "Manual Deploy" section
2. Click "Deploy latest commit"
3. Wait for deployment to complete
4. Monitor logs for any errors

### 3. Verify Health Check

Once deployed, visit:
- `https://your-app.onrender.com/health`

Should return:
```json
{"status": "healthy"}
```

### 4. Update Frontend Environment Variable

In Vercel dashboard:
1. Go to your project settings
2. Navigate to "Environment Variables"
3. Add or update:
   ```
   NEXT_PUBLIC_API_URL = https://your-backend.onrender.com
   ```
4. Redeploy frontend

### 5. Update CORS Again (After Vercel Deployment)

Once you have your Vercel URL:
1. Go back to Render
2. Update `ALLOWED_ORIGINS` to include your Vercel URL
3. Example:
   ```
   https://thelsc-mvp.vercel.app,https://thelsc-mvp-git-main.vercel.app,http://localhost:3000
   ```
4. Redeploy backend

---

## What Was Fixed in the Code

1. ✅ **Removed hardcoded SECRET_KEY** in `vendor.py`
2. ✅ **Added `/health` endpoint** in `main.py`
3. ✅ **Updated `render.yaml`** with health check path
4. ✅ **Enhanced CORS configuration** for production
5. ✅ **Added environment variable placeholders** in render.yaml

---

## Testing After Deployment

1. **Test Backend Health:**
   ```bash
   curl https://your-backend.onrender.com/health
   ```
   
2. **Test Registration API:**
   ```bash
   curl -X POST https://your-backend.onrender.com/auth/register \
     -H "Content-Type: application/json" \
     -d '{
       "email": "test@example.com",
       "password": "test123",
       "phone": "1234567890",
       "name": "Test User",
       "role": "customer"
     }'
   ```

3. **Test from Frontend:**
   - Open your Vercel deployment
   - Try registering a new customer
   - Try logging in
   - Check browser console for any CORS errors

---

## Common Issues & Quick Fixes

### "401 Unauthorized" Errors
- **Cause:** SECRET_KEY mismatch
- **Fix:** Ensure SECRET_KEY is set in Render and redeploy

### "CORS Policy" Errors
- **Cause:** Frontend URL not in ALLOWED_ORIGINS
- **Fix:** Add your Vercel URL to ALLOWED_ORIGINS and redeploy

### "Timed Out" During Deployment
- **Cause:** Health check failing
- **Fix:** The `/health` endpoint is now added. Just redeploy.

### Database Connection Errors
- **Cause:** Missing `statement_cache_size=0` in DATABASE_URL
- **Fix:** Ensure your DATABASE_URL includes this parameter

---

**After completing these steps, your deployment should work!**
