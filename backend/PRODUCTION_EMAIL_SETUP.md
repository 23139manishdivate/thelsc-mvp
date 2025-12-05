# Production Email Setup Guide

This guide will help you implement email sending for password reset functionality in production.

## Overview

Currently, the password reset system logs reset links to the console (development mode). For production, you need to configure an actual email service to send reset links to users' registered email addresses.

## Step-by-Step Implementation

### Step 1: Choose an Email Service Provider

You have several options:

#### Option A: SMTP (Simple Mail Transfer Protocol)
- **Best for**: Self-hosted or custom email servers
- **Providers**: Gmail SMTP, Outlook SMTP, SendGrid, Mailgun, AWS SES
- **Pros**: Full control, can use existing email infrastructure
- **Cons**: Requires SMTP server setup

#### Option B: Email Service APIs (Recommended)
- **Best for**: Production applications
- **Providers**: 
  - **SendGrid** (Free tier: 100 emails/day)
  - **Mailgun** (Free tier: 5,000 emails/month)
  - **AWS SES** (Pay-as-you-go, very cheap)
  - **Resend** (Free tier: 3,000 emails/month, modern API)
- **Pros**: Reliable, scalable, better deliverability, easy setup
- **Cons**: May have costs at scale

**Recommendation**: Start with **Resend** or **SendGrid** for simplicity and good free tiers.

---

### Step 2: Install Required Python Package

Choose based on your email service:

#### For SMTP (Gmail, Outlook, etc.):
```bash
cd backend
pip install aiosmtplib
```

#### For SendGrid:
```bash
pip install sendgrid
```

#### For Mailgun:
```bash
pip install requests
# Mailgun uses HTTP API, requests is usually already installed
```

#### For Resend (Recommended - Modern & Simple):
```bash
pip install resend
```

#### For AWS SES:
```bash
pip install boto3
```

---

### Step 3: Get API Credentials

#### For Resend (Recommended):
1. Go to https://resend.com
2. Sign up for a free account
3. Navigate to "API Keys" in dashboard
4. Create a new API key
5. Copy the API key (starts with `re_`)

#### For SendGrid:
1. Go to https://sendgrid.com
2. Sign up for a free account
3. Navigate to Settings → API Keys
4. Create a new API key with "Mail Send" permissions
5. Copy the API key

#### For Mailgun:
1. Go to https://www.mailgun.com
2. Sign up for a free account
3. Navigate to Settings → API Keys
4. Copy your API key and domain

#### For SMTP (Gmail):
1. Enable 2-Step Verification on your Google account
2. Go to https://myaccount.google.com/apppasswords
3. Generate an "App Password" for "Mail"
4. Use this password (not your regular Gmail password)

---

### Step 4: Set Environment Variables

Create or update your `.env` file in the `backend` directory:

#### For Resend:
```env
EMAIL_SERVICE=resend
RESEND_API_KEY=re_your_api_key_here
RESEND_FROM_EMAIL=noreply@yourdomain.com
FRONTEND_URL=https://yourdomain.com
ENVIRONMENT=production
```

#### For SendGrid:
```env
EMAIL_SERVICE=sendgrid
SENDGRID_API_KEY=SG.your_api_key_here
SENDGRID_FROM_EMAIL=noreply@yourdomain.com
FRONTEND_URL=https://yourdomain.com
ENVIRONMENT=production
```

#### For Mailgun:
```env
EMAIL_SERVICE=mailgun
MAILGUN_API_KEY=your_api_key_here
MAILGUN_DOMAIN=your_domain.mailgun.org
MAILGUN_FROM_EMAIL=noreply@yourdomain.com
FRONTEND_URL=https://yourdomain.com
ENVIRONMENT=production
```

#### For SMTP (Gmail):
```env
EMAIL_SERVICE=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your_app_password_here
SMTP_FROM_EMAIL=your-email@gmail.com
FRONTEND_URL=https://yourdomain.com
ENVIRONMENT=production
```

**Important**: 
- Add `.env` to your `.gitignore` file (if not already)
- Never commit API keys to version control
- Use environment variables in your production hosting platform

---

### Step 5: Update the Email Utility

Update `backend/app/utils/email.py` with your chosen email service. Here are implementations for each:

#### Option A: Resend (Recommended)

```python
"""
Email utility for sending password reset emails using Resend.
"""
import os
import logging

logger = logging.getLogger(__name__)

def send_password_reset_email(email: str, reset_token: str, frontend_url: str = None):
    """
    Send password reset email to user using Resend.
    """
    try:
        import resend
        
        # Get API key from environment
        api_key = os.getenv("RESEND_API_KEY")
        if not api_key:
            raise ValueError("RESEND_API_KEY environment variable is not set")
        
        # Initialize Resend client
        resend.api_key = api_key
        
        # Get frontend URL and from email
        if not frontend_url:
            frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
        
        from_email = os.getenv("RESEND_FROM_EMAIL", "noreply@yourdomain.com")
        reset_link = f"{frontend_url}/reset-password?token={reset_token}"
        
        # Send email
        params = {
            "from": from_email,
            "to": [email],
            "subject": "Reset Your Password - TheLSC",
            "html": f"""
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                    <h1 style="color: white; margin: 0;">TheLSC</h1>
                </div>
                <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                    <h2 style="color: #333; margin-top: 0;">Reset Your Password</h2>
                    <p>Hello,</p>
                    <p>We received a request to reset your password. Click the button below to create a new password:</p>
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="{reset_link}" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Reset Password</a>
                    </div>
                    <p style="font-size: 14px; color: #666;">Or copy and paste this link into your browser:</p>
                    <p style="font-size: 12px; color: #999; word-break: break-all;">{reset_link}</p>
                    <p style="font-size: 14px; color: #666; margin-top: 30px;">This link will expire in 1 hour.</p>
                    <p style="font-size: 14px; color: #666;">If you didn't request this, please ignore this email.</p>
                    <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                    <p style="font-size: 12px; color: #999; text-align: center;">© TheLSC - Your Daily Meal Solution</p>
                </div>
            </body>
            </html>
            """,
        }
        
        email_response = resend.Emails.send(params)
        logger.info(f"Password reset email sent to {email} via Resend. Email ID: {email_response.get('id')}")
        return True
        
    except ImportError:
        logger.error("Resend package not installed. Run: pip install resend")
        raise
    except Exception as e:
        logger.error(f"Failed to send password reset email via Resend: {e}")
        raise
```

#### Option B: SendGrid

```python
"""
Email utility for sending password reset emails using SendGrid.
"""
import os
import logging
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

logger = logging.getLogger(__name__)

def send_password_reset_email(email: str, reset_token: str, frontend_url: str = None):
    """
    Send password reset email to user using SendGrid.
    """
    try:
        # Get API key from environment
        api_key = os.getenv("SENDGRID_API_KEY")
        if not api_key:
            raise ValueError("SENDGRID_API_KEY environment variable is not set")
        
        # Get frontend URL and from email
        if not frontend_url:
            frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
        
        from_email = os.getenv("SENDGRID_FROM_EMAIL", "noreply@yourdomain.com")
        reset_link = f"{frontend_url}/reset-password?token={reset_token}"
        
        # Create email message
        message = Mail(
            from_email=from_email,
            to_emails=email,
            subject="Reset Your Password - TheLSC",
            html_content=f"""
            <!DOCTYPE html>
            <html>
            <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                    <h1 style="color: white; margin: 0;">TheLSC</h1>
                </div>
                <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                    <h2 style="color: #333; margin-top: 0;">Reset Your Password</h2>
                    <p>Hello,</p>
                    <p>We received a request to reset your password. Click the button below to create a new password:</p>
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="{reset_link}" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Reset Password</a>
                    </div>
                    <p style="font-size: 14px; color: #666;">Or copy and paste this link into your browser:</p>
                    <p style="font-size: 12px; color: #999; word-break: break-all;">{reset_link}</p>
                    <p style="font-size: 14px; color: #666; margin-top: 30px;">This link will expire in 1 hour.</p>
                    <p style="font-size: 14px; color: #666;">If you didn't request this, please ignore this email.</p>
                </div>
            </body>
            </html>
            """
        )
        
        # Send email
        sg = SendGridAPIClient(api_key)
        response = sg.send(message)
        
        if response.status_code == 202:
            logger.info(f"Password reset email sent to {email} via SendGrid")
            return True
        else:
            raise Exception(f"SendGrid API returned status code: {response.status_code}")
            
    except ImportError:
        logger.error("SendGrid package not installed. Run: pip install sendgrid")
        raise
    except Exception as e:
        logger.error(f"Failed to send password reset email via SendGrid: {e}")
        raise
```

#### Option C: SMTP (Gmail/Outlook)

```python
"""
Email utility for sending password reset emails using SMTP.
"""
import os
import logging
import aiosmtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

logger = logging.getLogger(__name__)

def send_password_reset_email(email: str, reset_token: str, frontend_url: str = None):
    """
    Send password reset email to user using SMTP.
    """
    try:
        # Get SMTP settings from environment
        smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_user = os.getenv("SMTP_USER")
        smtp_password = os.getenv("SMTP_PASSWORD")
        from_email = os.getenv("SMTP_FROM_EMAIL", smtp_user)
        
        if not smtp_user or not smtp_password:
            raise ValueError("SMTP_USER and SMTP_PASSWORD environment variables must be set")
        
        # Get frontend URL
        if not frontend_url:
            frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
        
        reset_link = f"{frontend_url}/reset-password?token={reset_token}"
        
        # Create email message
        message = MIMEMultipart("alternative")
        message["Subject"] = "Reset Your Password - TheLSC"
        message["From"] = from_email
        message["To"] = email
        
        # Create HTML content
        html_content = f"""
        <!DOCTYPE html>
        <html>
        <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                <h1 style="color: white; margin: 0;">TheLSC</h1>
            </div>
            <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                <h2 style="color: #333; margin-top: 0;">Reset Your Password</h2>
                <p>Hello,</p>
                <p>We received a request to reset your password. Click the button below to create a new password:</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="{reset_link}" style="background: #667eea; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">Reset Password</a>
                </div>
                <p style="font-size: 14px; color: #666;">Or copy and paste this link into your browser:</p>
                <p style="font-size: 12px; color: #999; word-break: break-all;">{reset_link}</p>
                <p style="font-size: 14px; color: #666; margin-top: 30px;">This link will expire in 1 hour.</p>
                <p style="font-size: 14px; color: #666;">If you didn't request this, please ignore this email.</p>
            </div>
        </body>
        </html>
        """
        
        # Create plain text content
        text_content = f"""
        Reset Your Password - TheLSC
        
        Hello,
        
        We received a request to reset your password. Use the following link to create a new password:
        
        {reset_link}
        
        This link will expire in 1 hour.
        
        If you didn't request this, please ignore this email.
        
        © TheLSC - Your Daily Meal Solution
        """
        
        # Attach parts
        message.attach(MIMEText(text_content, "plain"))
        message.attach(MIMEText(html_content, "html"))
        
        # Send email asynchronously
        async def send():
            await aiosmtplib.send(
                message,
                hostname=smtp_host,
                port=smtp_port,
                start_tls=True,
                username=smtp_user,
                password=smtp_password,
            )
        
        # Note: This requires async context. You may need to use asyncio.run() or await in async function
        import asyncio
        asyncio.run(send())
        
        logger.info(f"Password reset email sent to {email} via SMTP")
        return True
        
    except ImportError:
        logger.error("aiosmtplib package not installed. Run: pip install aiosmtplib")
        raise
    except Exception as e:
        logger.error(f"Failed to send password reset email via SMTP: {e}")
        raise
```

**Note**: For SMTP async, you might need to adjust the implementation based on your FastAPI async context.

---

### Step 6: Update Requirements

Add the email package to `backend/requirements.txt`:

#### For Resend:
```
resend
```

#### For SendGrid:
```
sendgrid
```

#### For SMTP:
```
aiosmtplib
```

---

### Step 7: Update Environment Detection

The code already checks `ENVIRONMENT=production` to determine if it should return the reset link in the API response. Make sure this is set in production.

---

### Step 8: Test in Production

1. **Set environment variables** in your production hosting platform (Render, Heroku, AWS, etc.)
2. **Deploy the updated code**
3. **Test the flow**:
   - Go to forgot password page
   - Enter a valid email
   - Check the email inbox (and spam folder)
   - Click the reset link
   - Reset the password

---

### Step 9: Verify Domain (Important for Deliverability)

For better email deliverability:

#### Resend:
- Add and verify your domain in Resend dashboard
- Update DNS records as instructed
- Use verified domain in `RESEND_FROM_EMAIL`

#### SendGrid:
- Verify your sender identity (single sender or domain)
- Complete domain authentication
- Use verified email/domain in `SENDGRID_FROM_EMAIL`

#### Mailgun:
- Verify your domain
- Add DNS records
- Use verified domain in `MAILGUN_FROM_EMAIL`

---

### Step 10: Monitor and Handle Errors

Add error handling and monitoring:

1. **Log email sending attempts** (already in place)
2. **Set up alerts** for failed email sends
3. **Monitor bounce rates** in your email service dashboard
4. **Handle rate limits** (most services have rate limits)

---

## Quick Start Checklist

- [ ] Choose email service provider
- [ ] Sign up and get API credentials
- [ ] Install required Python package
- [ ] Add environment variables to `.env` and production platform
- [ ] Update `backend/app/utils/email.py` with chosen implementation
- [ ] Update `backend/requirements.txt`
- [ ] Test locally (set `ENVIRONMENT=production` temporarily)
- [ ] Deploy to production
- [ ] Verify domain (for better deliverability)
- [ ] Test end-to-end in production
- [ ] Monitor email delivery

---

## Troubleshooting

### Emails not being received?
1. Check spam/junk folder
2. Verify API keys are correct
3. Check email service dashboard for errors
4. Verify domain/email is verified
5. Check logs for error messages

### Rate limit errors?
- Most free tiers have daily/monthly limits
- Consider upgrading plan or implementing queue system

### SMTP connection errors?
- Verify SMTP host and port
- Check firewall settings
- For Gmail, ensure "Less secure app access" is enabled OR use App Password

---

## Security Best Practices

1. **Never commit API keys** to version control
2. **Use environment variables** for all sensitive data
3. **Rotate API keys** periodically
4. **Monitor for suspicious activity** in email service dashboard
5. **Use HTTPS** for reset links (already implemented)
6. **Set appropriate token expiration** (currently 1 hour - good!)
7. **Rate limit** forgot password requests to prevent abuse

---

## Recommended Implementation Order

1. **Start with Resend** (easiest setup, modern API, good free tier)
2. **Test thoroughly** in staging environment
3. **Verify domain** for better deliverability
4. **Deploy to production**
5. **Monitor** email delivery rates

---

## Need Help?

- Resend Docs: https://resend.com/docs
- SendGrid Docs: https://docs.sendgrid.com
- Mailgun Docs: https://documentation.mailgun.com
- FastAPI Email: https://fastapi.tiangolo.com/advanced/async-sql-databases/

---

**Note**: The current implementation will automatically switch to email sending when `ENVIRONMENT=production` is set and the email service is configured. The development mode (console logging) will only work when `ENVIRONMENT=development` or when the environment variable is not set.

