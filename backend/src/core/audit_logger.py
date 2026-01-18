"""
Audit Logging Service

Provides structured audit logging for security-related events.
This module logs authentication events, password changes, and other
security-relevant activities for monitoring and compliance.

In production, these logs should be:
1. Persisted to a dedicated audit log database table
2. Sent to a SIEM system for real-time monitoring
3. Archived for compliance requirements

For now, we log to the application logger with structured data.
"""

import logging
from datetime import datetime
from typing import Optional, Dict, Any
from enum import Enum

logger = logging.getLogger("audit")

# Ensure audit logs are always captured
logger.setLevel(logging.INFO)


class AuditEvent(Enum):
    """Security-relevant events that should be audited."""
    
    # Authentication events
    LOGIN_SUCCESS = "login_success"
    LOGIN_FAILED = "login_failed"
    LOGOUT = "logout"
    
    # Sign-up events
    SIGNUP_STARTED = "signup_started"
    SIGNUP_COMPLETED = "signup_completed"
    SIGNUP_FAILED = "signup_failed"
    
    # Password events
    PASSWORD_CHANGE = "password_change"
    PASSWORD_RESET_REQUEST = "password_reset_request"
    PASSWORD_RESET_COMPLETE = "password_reset_complete"
    PASSWORD_RESET_FAILED = "password_reset_failed"
    
    # OAuth events
    OAUTH_LINK = "oauth_link"
    OAUTH_SIGNIN = "oauth_signin"
    OAUTH_SIGNIN_BLOCKED = "oauth_signin_blocked"  # New user tried OAuth signin
    
    # Session events
    SESSION_CREATED = "session_created"
    SESSION_REVOKED = "session_revoked"
    SESSION_EXPIRED = "session_expired"
    
    # Account events
    ACCOUNT_LOCKED = "account_locked"
    ACCOUNT_UNLOCKED = "account_unlocked"
    
    # User sync events
    USER_SYNC = "user_sync"
    USER_SYNC_FAILED = "user_sync_failed"


def log_audit_event(
    event: AuditEvent,
    user_email: Optional[str] = None,
    user_id: Optional[str] = None,
    clerk_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    success: bool = True,
    details: Optional[Dict[str, Any]] = None,
    error_message: Optional[str] = None,
):
    """
    Log an audit event for security monitoring.
    
    Args:
        event: The type of audit event
        user_email: Email of the user involved (if known)
        user_id: Internal user ID (if known)
        clerk_id: Clerk user ID (if known)
        ip_address: IP address of the request
        user_agent: User agent string from the request
        success: Whether the action was successful
        details: Additional context about the event
        error_message: Error message if the action failed
    
    Example:
        log_audit_event(
            event=AuditEvent.LOGIN_FAILED,
            user_email="user@example.com",
            ip_address="192.168.1.1",
            success=False,
            error_message="Invalid password",
            details={"attempt_count": 3}
        )
    """
    log_data = {
        "timestamp": datetime.utcnow().isoformat() + "Z",
        "event": event.value,
        "success": success,
        "user_email": user_email,
        "user_id": user_id,
        "clerk_id": clerk_id,
        "ip_address": ip_address,
        "user_agent": user_agent,
        "details": details or {},
    }
    
    if error_message:
        log_data["error"] = error_message
    
    # Format as structured log
    log_level = logging.INFO if success else logging.WARNING
    
    # Create a formatted message
    event_name = event.value.upper().replace("_", " ")
    status = "SUCCESS" if success else "FAILED"
    user_info = user_email or user_id or clerk_id or "unknown"
    
    message = f"AUDIT [{event_name}] {status} for user={user_info}"
    
    if error_message:
        message += f" error={error_message}"
    
    logger.log(log_level, message, extra={"audit_data": log_data})
    
    # TODO: In production, persist to database
    # This would look something like:
    # 
    # async def persist_audit_log(db: AsyncSession, log_data: dict):
    #     audit_record = AuditLog(
    #         event=log_data["event"],
    #         user_email=log_data["user_email"],
    #         user_id=log_data["user_id"],
    #         ip_address=log_data["ip_address"],
    #         user_agent=log_data["user_agent"],
    #         success=log_data["success"],
    #         details=json.dumps(log_data["details"]),
    #         error_message=log_data.get("error"),
    #         created_at=datetime.utcnow(),
    #     )
    #     db.add(audit_record)
    #     await db.commit()


def get_client_ip(request) -> Optional[str]:
    """
    Extract the client IP address from a FastAPI request.
    Handles X-Forwarded-For headers for reverse proxy setups.
    """
    # Check for X-Forwarded-For header (common with reverse proxies)
    forwarded_for = request.headers.get("x-forwarded-for")
    if forwarded_for:
        # Take the first IP in the chain (original client)
        return forwarded_for.split(",")[0].strip()
    
    # Check for X-Real-IP header
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip
    
    # Fall back to direct client IP
    if hasattr(request, "client") and request.client:
        return request.client.host
    
    return None


def get_user_agent(request) -> Optional[str]:
    """Extract the User-Agent header from a FastAPI request."""
    return request.headers.get("user-agent")


# Convenience functions for common audit events

def audit_login_success(
    user_email: str,
    user_id: Optional[str] = None,
    clerk_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    auth_method: str = "password",
):
    """Log a successful login."""
    log_audit_event(
        event=AuditEvent.LOGIN_SUCCESS,
        user_email=user_email,
        user_id=user_id,
        clerk_id=clerk_id,
        ip_address=ip_address,
        user_agent=user_agent,
        success=True,
        details={"auth_method": auth_method}
    )


def audit_login_failed(
    user_email: str,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    reason: str = "Invalid credentials",
):
    """Log a failed login attempt."""
    log_audit_event(
        event=AuditEvent.LOGIN_FAILED,
        user_email=user_email,
        ip_address=ip_address,
        user_agent=user_agent,
        success=False,
        error_message=reason,
    )


def audit_signup_completed(
    user_email: str,
    user_id: str,
    clerk_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    role: str = "customer",
):
    """Log a successful signup completion."""
    log_audit_event(
        event=AuditEvent.SIGNUP_COMPLETED,
        user_email=user_email,
        user_id=user_id,
        clerk_id=clerk_id,
        ip_address=ip_address,
        user_agent=user_agent,
        success=True,
        details={"role": role}
    )


def audit_password_change(
    user_email: str,
    user_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    method: str = "user_initiated",
):
    """Log a password change event."""
    log_audit_event(
        event=AuditEvent.PASSWORD_CHANGE,
        user_email=user_email,
        user_id=user_id,
        ip_address=ip_address,
        user_agent=user_agent,
        success=True,
        details={"method": method}
    )


def audit_oauth_blocked(
    user_email: str,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    oauth_provider: str = "google",
):
    """Log when OAuth sign-in is blocked for a new user."""
    log_audit_event(
        event=AuditEvent.OAUTH_SIGNIN_BLOCKED,
        user_email=user_email,
        ip_address=ip_address,
        user_agent=user_agent,
        success=False,
        error_message="User does not exist - OAuth signin blocked",
        details={"oauth_provider": oauth_provider}
    )


def audit_user_sync(
    user_email: str,
    user_id: str,
    clerk_id: Optional[str] = None,
    is_new_user: bool = False,
    role: str = "customer",
):
    """Log a user sync event."""
    log_audit_event(
        event=AuditEvent.USER_SYNC,
        user_email=user_email,
        user_id=user_id,
        clerk_id=clerk_id,
        success=True,
        details={
            "is_new_user": is_new_user,
            "role": role
        }
    )
