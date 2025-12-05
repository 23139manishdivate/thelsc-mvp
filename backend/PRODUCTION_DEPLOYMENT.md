# Production Deployment Guide - Password Reset with Resend

## ✅ Setup Complete

Your code is now production-ready with Resend email integration!

## Current Configuration

- ✅ Resend API key configured (set via environment variable)
- ✅ Email utility updated with Resend implementation
- ✅ Requirements.txt updated with `resend` package
- ✅ Environment variables configured in `.env`

## How It Works

### Development Mode (Current)
- When `ENVIRONMENT=development` (or not set)
- Reset links are logged to console
- Reset link is also returned in API response (shown in browser)

### Production Mode
- When `ENVIRONMENT=production`
- Emails are sent via Resend to user's registered email
- Reset link is NOT returned in API response (security)

## Testing Locally

### Test in Development Mode (Current Setup)
1. Start your backend server
2. Go to forgot password page
3. Enter an email
4. Check console for reset link OR see it displayed in browser

### Test Email Sending (Simulate Production)
1. Update `.env` file:
   ```env
   ENVIRONMENT=production
   ```
2. Restart backend server
3. Request password reset
4. Check the email inbox (or Resend dashboard for delivery status)

## Production Deployment Steps

### Step 1: Set Environment Variables in Your Hosting Platform

Add these environment variables in your production hosting platform (Render, Heroku, AWS, etc.):

```env
# Required
ENVIRONMENT=production
RESEND_API_KEY=re_your_api_key_here
RESEND_FROM_EMAIL=onboarding@resend.dev
FRONTEND_URL=https://yourdomain.com

# Database (your production database URL)
DATABASE_URL=postgresql+asyncpg://user:password@host:port/dbname

# Security
SECRET_KEY=your-strong-secret-key-here

# CORS
ALLOWED_ORIGINS=https://yourdomain.com
```

### Step 2: Verify Domain in Resend (Recommended)

For better email deliverability:

1. Go to https://resend.com/domains
2. Click "Add Domain"
3. Add your domain (e.g., `yourdomain.com`)
4. Add the DNS records provided by Resend to your domain's DNS settings
5. Wait for verification (usually a few minutes)
6. Once verified, update `RESEND_FROM_EMAIL` to use your domain:
   ```env
   RESEND_FROM_EMAIL=noreply@yourdomain.com
   ```

**Note**: Until domain is verified, you can use `onboarding@resend.dev` (current setting)

### Step 3: Deploy Code

1. Commit and push your code:
   ```bash
   git add .
   git commit -m "Add Resend email integration for password reset"
   git push
   ```

2. Deploy to your hosting platform

3. Ensure environment variables are set in production

### Step 4: Test in Production

1. Go to your production forgot password page
2. Enter a valid email address
3. Check the email inbox (and spam folder)
4. Click the reset link
5. Reset the password

## Monitoring

### Check Email Delivery

1. **Resend Dashboard**: https://resend.com/emails
   - View all sent emails
   - Check delivery status
   - See bounce/complaint rates

2. **Backend Logs**:
   - Check logs for email sending confirmations
   - Look for any errors

### Common Issues

#### Emails Not Being Received?
1. Check spam/junk folder
2. Verify `RESEND_API_KEY` is correct in production
3. Check Resend dashboard for delivery status
4. Ensure domain is verified (if using custom domain)

#### Rate Limits?
- Resend free tier: 3,000 emails/month
- Check usage in Resend dashboard
- Upgrade plan if needed

## Security Checklist

- ✅ API key stored in environment variables (not in code)
- ✅ `.env` file in `.gitignore` (won't be committed)
- ✅ Reset tokens expire in 1 hour
- ✅ Tokens are single-use (marked as used after reset)
- ✅ HTTPS required for reset links (production)
- ✅ No email enumeration (always returns success message)

## Next Steps

1. **Verify Domain** (for better deliverability)
2. **Test Email Sending** (set `ENVIRONMENT=production` locally)
3. **Deploy to Production**
4. **Monitor Email Delivery** in Resend dashboard

## Support

- Resend Docs: https://resend.com/docs
- Resend Dashboard: https://resend.com
- Check logs for detailed error messages

---

**Your code is production-ready!** 🚀

Just set `ENVIRONMENT=production` and configure the environment variables in your hosting platform.

