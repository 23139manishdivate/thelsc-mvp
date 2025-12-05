"""
Email utility for sending password reset emails.
Uses Resend for production, console logging for development.
"""
import os
import logging

logger = logging.getLogger(__name__)

def send_password_reset_email(email: str, reset_token: str, frontend_url: str = None):
    """
    Send password reset email to user.
    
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
        try:
            import resend
            
            # Initialize Resend client
            resend.api_key = resend_api_key
            
            # Send email
            params = {
                "from": resend_from_email,
                "to": [email],
                "subject": "Reset Your Password - TheLSC",
                "html": f"""
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                        <h1 style="color: white; margin: 0; font-size: 28px;">TheLSC</h1>
                        <p style="color: rgba(255, 255, 255, 0.9); margin: 5px 0 0 0; font-size: 14px;">Your Daily Meal Solution</p>
                    </div>
                    <div style="background: #ffffff; padding: 30px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        <h2 style="color: #333; margin-top: 0; font-size: 24px;">Reset Your Password</h2>
                        <p style="color: #666; font-size: 16px;">Hello,</p>
                        <p style="color: #666; font-size: 16px;">We received a request to reset your password. Click the button below to create a new password:</p>
                        <div style="text-align: center; margin: 30px 0;">
                            <a href="{reset_link}" style="background: #667eea; color: white; padding: 14px 32px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; font-size: 16px; box-shadow: 0 2px 4px rgba(102, 126, 234, 0.3);">Reset Password</a>
                        </div>
                        <p style="font-size: 14px; color: #999; margin-top: 30px;">Or copy and paste this link into your browser:</p>
                        <p style="font-size: 12px; color: #999; word-break: break-all; background: #f9f9f9; padding: 10px; border-radius: 4px; margin: 10px 0;">{reset_link}</p>
                        <div style="background: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; margin: 20px 0; border-radius: 4px;">
                            <p style="font-size: 14px; color: #856404; margin: 0;">
                                <strong>⏰ Important:</strong> This link will expire in 1 hour.
                            </p>
                        </div>
                        <p style="font-size: 14px; color: #666; margin-top: 20px;">If you didn't request this password reset, please ignore this email. Your password will remain unchanged.</p>
                        <hr style="border: none; border-top: 1px solid #eee; margin: 30px 0;">
                        <p style="font-size: 12px; color: #999; text-align: center; margin: 0;">© {os.getenv("CURRENT_YEAR", "2024")} TheLSC - Your Daily Meal Solution</p>
                        <p style="font-size: 11px; color: #bbb; text-align: center; margin: 5px 0 0 0;">This is an automated email. Please do not reply.</p>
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
            # Fall back to console logging
            _log_to_console(email, reset_link)
            return True
        except Exception as e:
            logger.error(f"Failed to send password reset email via Resend: {e}")
            # Fall back to console logging in case of error
            _log_to_console(email, reset_link)
            return True
    else:
        # Development mode: log to console
        _log_to_console(email, reset_link)
        return True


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
