# 🔧 Fix: Resend Domain Verification Error

## The Problem

Resend is blocking emails because:
- You're using `onboarding@resend.dev` or your personal email as the `from` address
- Resend only allows sending to other recipients when using a **verified domain**

## The Solution

### Step 1: Check Your Verified Domain in Resend

1. Go to: https://resend.com/domains
2. Find your **verified domain** (should show green checkmark ✅)
3. Note the domain (e.g., `yourdomain.com`)

### Step 2: Update `RESEND_FROM_EMAIL` in Render

1. Go to: https://dashboard.render.com → Your Backend Service → Environment
2. Find `RESEND_FROM_EMAIL` variable
3. **Change it to use your verified domain**:

**Before (Wrong)**:
```
RESEND_FROM_EMAIL=onboarding@resend.dev
```
or
```
RESEND_FROM_EMAIL=aniruddhabhavsar4@gmail.com
```

**After (Correct)**:
```
RESEND_FROM_EMAIL=noreply@yourdomain.com
```
or
```
RESEND_FROM_EMAIL=support@yourdomain.com
```
or
```
RESEND_FROM_EMAIL=hello@yourdomain.com
```

**Replace `yourdomain.com` with your actual verified domain!**

### Step 3: Save and Restart

1. Click **"Save Changes"** in Render
2. Wait for service to restart (or manually restart)
3. Test again!

---

## Common Verified Domain Formats

If your domain is `example.com`, you can use:
- `noreply@example.com` ✅
- `support@example.com` ✅
- `hello@example.com` ✅
- `no-reply@example.com` ✅
- `info@example.com` ✅

**Any email address using your verified domain will work!**

---

## If Domain is Not Verified Yet

If you haven't verified a domain:

1. Go to: https://resend.com/domains
2. Click **"Add Domain"**
3. Enter your domain (e.g., `yourdomain.com`)
4. Add the DNS records provided by Resend to your domain's DNS settings
5. Wait for verification (usually a few minutes)
6. Once verified ✅, update `RESEND_FROM_EMAIL` as shown above

---

## Quick Checklist

- [ ] Domain is verified in Resend (green checkmark ✅)
- [ ] `RESEND_FROM_EMAIL` uses your verified domain (not `@resend.dev` or personal email)
- [ ] Updated environment variable in Render
- [ ] Restarted backend service
- [ ] Tested forgot password flow

---

## Example

If your verified domain is `thelsc.com`:

```env
RESEND_FROM_EMAIL=noreply@thelsc.com
```

That's it! Once you update this, Resend will allow sending emails to any recipient.

