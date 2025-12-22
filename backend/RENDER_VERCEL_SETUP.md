# Environment Variables Setup for Render & Vercel

## IMPORTANT: Common Deployment Errors

### "Tenant or user not found" Error (Database Connection)

This error occurs when the `DATABASE_URL` environment variable is:
- **Not set** in Render
- **Incorrectly formatted**
- **Using wrong credentials**
- **Using pgbouncer connection string** (should use direct connection)

**How to Fix:**

1. **Get your Supabase Connection String:**
   - Go to Supabase Dashboard → Your Project → Settings → Database
   - Scroll to "Connection string" section
   - Select "URI" format (NOT "Session mode" or "Transaction mode")
   - Copy the connection string (it should look like: `postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres`)

2. **IMPORTANT: Use Direct Connection (Port 5432), NOT Pooler (Port 6543)**
   - For Supabase, use the **direct connection** on port **5432**
   - The connection string should look like: `postgresql://postgres:[PASSWORD]@db.[project-ref].supabase.co:5432/postgres`
   - Do NOT use the pooler connection (port 6543) as it can cause "Tenant or user not found" errors

3. **Set DATABASE_URL in Render:**
   - Go to Render Dashboard → Your Service → Environment tab
   - Add/Update `DATABASE_URL` with your Supabase connection string
   - Format: `postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres`
   - Replace `[YOUR-PASSWORD]` with your actual database password
   - Replace `[PROJECT-REF]` with your Supabase project reference

4. **Verify the Connection String:**
   - Should start with `postgresql://`
   - Should NOT contain `?pgbouncer=true` or similar query parameters
   - Should use port `5432` (direct connection) not `6543` (pooler)

5. **Save and Redeploy:**
   - Click "Save Changes" in Render
   - The service will automatically restart
   - Check logs to verify connection is successful

### Other Common Errors

1. **Missing environment variables** in Render (backend)
2. **Database table not created** - The `password_reset_tokens` table needs to exist in Supabase
3. **Backend not restarted** after deployment

---

## Step 1: Add Environment Variables in Render (Backend)

### How to Add Environment Variables in Render

1. **Go to Render Dashboard**: <https://dashboard.render.com>
2. **Select your Backend Service** (the one running your FastAPI app)
3. **Click on "Environment"** tab (in the left sidebar)
4. **Click "Add Environment Variable"** button
5. **Add each variable one by one**:

```env
ENVIRONMENT=production
```

```env
RESEND_API_KEY=re_SZpnyLX9_CWpE5g39KcBF7SL68kaRmcWy
```

```env
RESEND_FROM_EMAIL=your-verified-domain-email@yourdomain.com
```

*(Replace with your actual verified domain email from Resend)*

```env
FRONTEND_URL=https://your-frontend-domain.vercel.app
```

*(Replace with your actual Vercel frontend URL)*

```env
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
```

**CRITICAL**: 
- Replace `[YOUR-PASSWORD]` with your Supabase database password
- Replace `[PROJECT-REF]` with your Supabase project reference (found in project settings)
- Use port **5432** (direct connection), NOT 6543 (pooler)
- Get the connection string from: Supabase Dashboard → Settings → Database → Connection string → URI
- The URL should start with `postgresql://` (the app will automatically convert it to `postgresql+asyncpg://`)

```env
SECRET_KEY=your-jwt-secret-key
```

*(This should already be set, but verify it's correct)*

```env
ALLOWED_ORIGINS=https://your-frontend-domain.vercel.app
```

*(Replace with your actual Vercel frontend URL)*

### Push Notifications - VAPID Keys

**IMPORTANT**: Push notifications require VAPID keys to be configured. Generate them first:

1. **Generate VAPID Keys** (run locally):
   ```bash
   cd backend
   python3 generate_vapid_keys.py
   ```

2. **Copy the generated keys** and add them to Render:

```env
VAPID_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----
your-private-key-here
-----END PRIVATE KEY-----
```

**Note**: For multi-line private key in Render:
- Click "Add Environment Variable"
- Key: `VAPID_PRIVATE_KEY`
- Value: Paste the entire private key including `-----BEGIN PRIVATE KEY-----` and `-----END PRIVATE KEY-----`
- Render will handle the newlines correctly

```env
VAPID_PUBLIC_KEY=your-vapid-public-key-here
```

```env
VAPID_CLAIMS_EMAIL=mailto:support@thelsc.in
```

*(This is just an identifier for VAPID protocol - not for receiving emails)*

6. **After adding all variables, click "Save Changes"**
7. **Render will automatically restart your service** with the new environment variables

---

## Step 2: Verify Database Table Exists (CRITICAL!)

The `password_reset_tokens` table must exist in your Supabase database. If it doesn't, the endpoint will fail.

### Check if Table Exists

1. Go to your **Supabase Dashboard**
2. Navigate to **SQL Editor**
3. Run this query to check:

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'password_reset_tokens';
```

### If Table Doesn't Exist, Create It

Run this SQL in Supabase SQL Editor:

```sql
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token ON password_reset_tokens(token);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at ON password_reset_tokens(expires_at);
```

**Note**: The table should be created automatically when the backend starts (if `Base.metadata.create_all` is working), but if it's not, run the SQL above.

---

## Step 3: Restart Backend Service

After adding environment variables:

1. Go to Render dashboard
2. Click on your backend service
3. Click **"Manual Deploy"** → **"Deploy latest commit"**
   - OR click **"Restart"** if the service is already running

This ensures the new environment variables are loaded.

---

## Step 4: Verify Backend is Working

### Test the Endpoint

1. Go to your backend API docs: `https://your-backend.onrender.com/docs`
2. Find the `/auth/forgot-password` endpoint
3. Test it with a valid email
4. Check the response

### Check Backend Logs

1. In Render dashboard, go to your service
2. Click **"Logs"** tab
3. Look for any errors related to:
   - Resend API
   - Database connection
   - Missing environment variables

---

## Step 5: Frontend Environment Variables (Vercel)

The frontend needs the API URL and VAPID public key:

1. Go to **Vercel Dashboard**: <https://vercel.com/dashboard>
2. Select your **Frontend Project**
3. Go to **Settings** → **Environment Variables**
4. Verify you have:

```env
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com
```

5. **Add VAPID Public Key** (same public key from backend):

```env
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-vapid-public-key-here
```

**Important**: Use the **same public key** that you set as `VAPID_PUBLIC_KEY` in Render backend.

6. **Redeploy** your frontend after adding the environment variable

---

## Step 6: Test the Flow

1. Go to your live frontend: `https://your-frontend.vercel.app/forgot-password`
2. Enter a **valid email** that exists in your database
3. Click "Send Reset Link"
4. Check:
   - **Backend logs** in Render (for any errors)
   - **Resend dashboard** (<https://resend.com/emails>) to see if email was sent
   - **Email inbox** (and spam folder)

---

## Troubleshooting "Not Found" Error

### If you still see "Not Found"

1. **Check API URL**: Verify `NEXT_PUBLIC_API_URL` in Vercel points to correct backend
2. **Check CORS**: Verify `ALLOWED_ORIGINS` in Render includes your Vercel URL
3. **Check Endpoint**: Verify backend is deployed with latest code (the `/auth/forgot-password` endpoint exists)
4. **Check Database**: Verify `password_reset_tokens` table exists
5. **Check Logs**: Look at Render logs for specific error messages

### Common Issues

#### Issue: "404 Not Found" on API call

- **Solution**: Check that the endpoint path is correct: `/auth/forgot-password`
- Verify backend is running and deployed

#### Issue: "500 Internal Server Error"

- **Solution**: Check Render logs for specific error
- Likely causes: Missing env vars, database connection issue, Resend API error

#### Issue: Email not being sent

- **Solution**:
  - Check `RESEND_API_KEY` is correct in Render
  - Check `ENVIRONMENT=production` is set
  - Check Resend dashboard for delivery status
  - Check Render logs for Resend errors

#### Issue: Database error / "Tenant or user not found"

- **Solution**:
  - **CRITICAL**: Verify `DATABASE_URL` uses direct connection (port 5432), not pooler (port 6543)
  - Format should be: `postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres`
  - Verify password is correct (check Supabase Dashboard → Settings → Database)
  - Verify project reference is correct
  - Ensure `DATABASE_URL` is set in Render Environment tab
  - Check that connection string doesn't have `?pgbouncer=true` or similar query params
  - Verify `password_reset_tokens` table exists in Supabase
  - Check Render logs for detailed error messages (the app now provides helpful error messages)

---

## Quick Checklist

- [ ] Added `ENVIRONMENT=production` in Render
- [ ] Added `RESEND_API_KEY` in Render
- [ ] Added `RESEND_FROM_EMAIL` in Render (with verified domain email)
- [ ] Added `FRONTEND_URL` in Render (your Vercel URL)
- [ ] Verified `DATABASE_URL` in Render (Supabase direct connection string on port 5432, NOT pooler on 6543)
- [ ] Generated VAPID keys using `python3 generate_vapid_keys.py`
- [ ] Added `VAPID_PRIVATE_KEY` in Render (full PEM format)
- [ ] Added `VAPID_PUBLIC_KEY` in Render
- [ ] Added `VAPID_CLAIMS_EMAIL` in Render
- [ ] Added `NEXT_PUBLIC_VAPID_PUBLIC_KEY` in Vercel (same as backend public key)
- [ ] Verified `password_reset_tokens` table exists in Supabase
- [ ] Restarted/Redeployed backend service in Render
- [ ] Verified `NEXT_PUBLIC_API_URL` in Vercel (points to Render backend)
- [ ] Redeployed frontend after adding VAPID key
- [ ] Tested the forgot password flow
- [ ] Tested push notification subscription in frontend
- [ ] Checked Render logs for errors
- [ ] Checked Resend dashboard for email delivery

---

## Need Help?

1. **Check Render Logs**: Most errors will show up here
2. **Check Resend Dashboard**: <https://resend.com/emails> - See if emails are being sent
3. **Check Supabase Logs**: Verify database connections
4. **Test API Directly**: Use the `/docs` endpoint to test the API
