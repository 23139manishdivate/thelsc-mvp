"""
Email utility for sending password reset emails.
Uses Resend for production, console logging for development.
"""
import os
import logging
import asyncio
from concurrent.futures import ThreadPoolExecutor

logger = logging.getLogger(__name__)

# Thread pool for async email sending (non-blocking)
_executor = ThreadPoolExecutor(max_workers=2)

def send_password_reset_email(email: str, reset_token: str, frontend_url: str = None):
    """
    Send password reset email to user.
    Uses fire-and-forget pattern to avoid blocking the request.
    
    Args:
        email: User's email address
        reset_token: The reset token to include in the link
        frontend_url: Frontend URL for constructing reset link (optional)
    """
    # Get frontend URL from environment or use default
    if not frontend_url:
        frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
    
    reset_link = f"{frontend_url}/reset-password?token={reset_token}"
    
    # Check if we're in production mode
    environment = os.getenv("ENVIRONMENT", "development").lower()
    is_production = environment == "production"
    
    # Check if Resend is configured
    resend_api_key = os.getenv("RESEND_API_KEY")
    resend_from_email = os.getenv("RESEND_FROM_EMAIL", "onboarding@resend.dev")
    
    # Use Resend in production if API key is available
    if is_production and resend_api_key:
        # Send email asynchronously (fire-and-forget) to avoid blocking
        _executor.submit(_send_resend_email, email, reset_token, reset_link, resend_api_key, resend_from_email)
        logger.info(f"Password reset email queued for {email}")
        return True
    else:
        # Development mode: log to console
        _log_to_console(email, reset_link)
        return True


def _send_resend_email(email: str, reset_token: str, reset_link: str, api_key: str, from_email: str):
    """Internal function to send email via Resend (runs in thread pool)."""
    try:
        import resend
        
        # Initialize Resend client
        resend.api_key = api_key
        
        # Brand colors from website
        # Primary: hsl(160 84% 39%) = #10b981 (Emerald)
        # Secondary: hsl(38 92% 50%) = #f59e0b (Amber)
        # Gradient: linear-gradient(135deg, #10b981 0%, #f59e0b 100%)
        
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
                <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
            </head>
            <body style="margin: 0; padding: 0; font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f5f5f5; line-height: 1.6;">
                <table role="presentation" style="width: 100%; border-collapse: collapse; background-color: #f5f5f5; padding: 20px;">
                    <tr>
                        <td align="center" style="padding: 20px 0;">
                            <table role="presentation" style="max-width: 600px; width: 100%; border-collapse: collapse; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
                                <!-- Header with Gradient -->
                                <tr>
                                    <td style="background: linear-gradient(135deg, #10b981 0%, #f59e0b 100%); padding: 40px 30px; text-align: center;">
                                        <h1 style="margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: 32px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px;">TheLSC</h1>
                                        <p style="margin: 8px 0 0 0; font-size: 14px; color: rgba(255, 255, 255, 0.95); font-weight: 500;">Your Daily Meal Solution</p>
                                    </td>
                                </tr>
                                
                                <!-- Main Content -->
                                <tr>
                                    <td style="padding: 40px 30px;">
                                        <h2 style="margin: 0 0 20px 0; font-family: 'Space Grotesk', sans-serif; font-size: 24px; font-weight: 600; color: #1f2937; letter-spacing: -0.3px;">Reset Your Password</h2>
                                        
                                        <p style="margin: 0 0 16px 0; font-size: 16px; color: #4b5563; line-height: 1.6;">Hello,</p>
                                        
                                        <p style="margin: 0 0 32px 0; font-size: 16px; color: #4b5563; line-height: 1.6;">We received a request to reset your password. Click the button below to create a new password:</p>
                                        
                                        <!-- Reset Button -->
                                        <table role="presentation" style="width: 100%; border-collapse: collapse; margin: 32px 0;">
                                            <tr>
                                                <td align="center" style="padding: 0;">
                                                    <a href="{reset_link}" style="display: inline-block; background: linear-gradient(135deg, #10b981 0%, #f59e0b 100%); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px; box-shadow: 0 4px 6px rgba(16, 185, 129, 0.25); transition: all 0.2s;">Reset Password</a>
                                                </td>
                                            </tr>
                                        </table>
                                        
                                        <!-- Alternative Link -->
                                        <p style="margin: 32px 0 8px 0; font-size: 14px; color: #6b7280;">Or copy and paste this link into your browser:</p>
                                        <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; margin: 8px 0 24px 0;">
                                            <p style="margin: 0; font-size: 12px; color: #6b7280; word-break: break-all; font-family: monospace;">{reset_link}</p>
                                        </div>
                                        
                                        <!-- Warning Box -->
                                        <div style="background-color: #fef3c7; border-left: 4px solid #f59e0b; border-radius: 6px; padding: 16px; margin: 24px 0;">
                                            <p style="margin: 0; font-size: 14px; color: #92400e; font-weight: 500;">Important: This link will expire in 1 hour.</p>
                                        </div>
                                        
                                        <p style="margin: 24px 0 0 0; font-size: 14px; color: #6b7280; line-height: 1.6;">If you didn't request this password reset, please ignore this email. Your password will remain unchanged.</p>
                                    </td>
                                </tr>
                                
                                <!-- Footer -->
                                <tr>
                                    <td style="padding: 30px; background-color: #f9fafb; border-top: 1px solid #e5e7eb;">
                                        <p style="margin: 0 0 8px 0; font-size: 12px; color: #9ca3af; text-align: center;">© 2025 TheLSC - Your Daily Meal Solution</p>
                                        <p style="margin: 0; font-size: 11px; color: #d1d5db; text-align: center;">This is an automated email. Please do not reply.</p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                </table>
            </body>
            </html>
            """,
        }
        
        email_response = resend.Emails.send(params)
        logger.info(f"Password reset email sent to {email} via Resend. Email ID: {email_response.get('id')}")
        return True
        
    except ImportError:
        logger.error("Resend package not installed. Run: pip install resend")
        return False
    except Exception as e:
        logger.error(f"Failed to send password reset email via Resend: {e}")
        return False


def _log_to_console(email: str, reset_link: str):
    """Helper function to log reset link to console (development mode)."""
    logger.info(f"Password reset email for {email}")
    logger.info(f"Reset link: {reset_link}")
    print(f"\n{'='*60}")
    print(f"PASSWORD RESET EMAIL (Development Mode)")
    print(f"{'='*60}")
    print(f"To: {email}")
    print(f"Subject: Reset Your Password")
    print(f"\nClick the following link to reset your password:")
    print(f"{reset_link}")
    print(f"\nThis link will expire in 1 hour.")
    print(f"{'='*60}\n")
