# Quick Fix Guide - "Not Found" Error

## Immediate Steps to Fix

### 1. Add Environment Variables in Render (5 minutes)

**Go to**: <https://dashboard.render.com> → Your Backend Service → Environment

**Add these variables**:

```
ENVIRONMENT=production
RESEND_API_KEY=re_SZpnyLX9_CWpE5g39KcBF7SL68kaRmcWy
RESEND_FROM_EMAIL=your-verified-email@yourdomain.com
FRONTEND_URL=https://your-frontend.vercel.app
```

**Then**: Click "Save Changes" and wait for service to restart.

---

### 2. Create Database Table in Supabase (2 minutes)

**Go to**: Supabase Dashboard → SQL Editor

**Run this SQL**:

```sql
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token ON password_reset_tokens(token);
```

---

### 3. Restart Backend in Render (1 minute)

**Go to**: Render Dashboard → Your Service → Manual Deploy → Deploy latest commit

---

### 4. Test Again

Go to: `https://your-frontend.vercel.app/forgot-password`

Enter a valid email and test.

---

## If Still Not Working

### Check Backend Logs in Render

1. Go to Render → Your Service → Logs
2. Look for errors related to:
   - "password_reset_tokens" table
   - Resend API
   - Environment variables

### Check API Endpoint

1. Go to: `https://your-backend.onrender.com/docs`
2. Look for `/auth/forgot-password` endpoint
3. Test it directly

### Common Issues

**"Table doesn't exist"** → Run the SQL migration above

**"Resend API error"** → Check `RESEND_API_KEY` is correct

**"404 Not Found"** → Backend might not have latest code, redeploy

---

## Full Setup Guide

See `backend/RENDER_VERCEL_SETUP.md` for complete instructions.
