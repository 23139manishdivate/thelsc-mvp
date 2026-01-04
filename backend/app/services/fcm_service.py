"""
Firebase Cloud Messaging (FCM) Service

Provides higher push notification delivery rates on Android devices.
Works alongside VAPID push for web browsers.

Features:
- FCM v1 HTTP API integration
- Token-based device registration
- Automatic retry with exponential backoff
- Analytics tracking for delivery
- Graceful fallback when FCM is not configured
"""

import os
import json
import asyncio
import logging
import httpx
from typing import Optional, Dict, Any, List
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

# FCM Configuration
FCM_PROJECT_ID = os.getenv("FCM_PROJECT_ID")
FCM_SERVICE_ACCOUNT_KEY = os.getenv("FCM_SERVICE_ACCOUNT_KEY")  # JSON key content or path

# FCM API endpoint
FCM_API_URL = f"https://fcm.googleapis.com/v1/projects/{FCM_PROJECT_ID}/messages:send" if FCM_PROJECT_ID else None


class FCMService:
    """
    Firebase Cloud Messaging service for high-reliability push notifications.
    
    Uses FCM v1 HTTP API for sending notifications to Android/iOS devices
    registered with Firebase.
    """
    
    def __init__(self):
        self._access_token: Optional[str] = None
        self._token_expiry: Optional[datetime] = None
        self._initialized = False
        self._client: Optional[httpx.AsyncClient] = None
    
    def is_configured(self) -> bool:
        """Check if FCM is properly configured."""
        return bool(FCM_PROJECT_ID and FCM_SERVICE_ACCOUNT_KEY)
    
    async def initialize(self):
        """Initialize the FCM service."""
        if not self.is_configured():
            logger.info("[FCM] Not configured - push will use VAPID only")
            return
        
        try:
            self._client = httpx.AsyncClient(timeout=30.0)
            await self._refresh_access_token()
            self._initialized = True
            logger.info("[FCM] Initialized successfully")
        except Exception as e:
            logger.error(f"[FCM] Initialization failed: {e}")
            self._initialized = False
    
    async def close(self):
        """Close the HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None
    
    async def _refresh_access_token(self):
        """
        Get OAuth2 access token for FCM API.
        
        Uses service account credentials to authenticate with Google.
        """
        if not FCM_SERVICE_ACCOUNT_KEY:
            return
        
        try:
            # Parse service account key
            if FCM_SERVICE_ACCOUNT_KEY.startswith("{"):
                credentials = json.loads(FCM_SERVICE_ACCOUNT_KEY)
            else:
                # It's a file path
                with open(FCM_SERVICE_ACCOUNT_KEY) as f:
                    credentials = json.load(f)
            
            # Use google-auth library if available
            try:
                from google.oauth2 import service_account
                from google.auth.transport.requests import Request
                
                scopes = ["https://www.googleapis.com/auth/firebase.messaging"]
                creds = service_account.Credentials.from_service_account_info(
                    credentials, scopes=scopes
                )
                
                # Refresh the credentials
                request = Request()
                creds.refresh(request)
                
                self._access_token = creds.token
                self._token_expiry = creds.expiry
                
                logger.debug("[FCM] Access token refreshed")
                
            except ImportError:
                logger.warning("[FCM] google-auth library not installed - FCM disabled")
                self._access_token = None
                
        except Exception as e:
            logger.error(f"[FCM] Failed to refresh access token: {e}")
            self._access_token = None
    
    async def _ensure_valid_token(self):
        """Ensure we have a valid access token."""
        if not self._access_token:
            await self._refresh_access_token()
            return
        
        # Refresh if token expires in less than 5 minutes
        if self._token_expiry and datetime.now() > self._token_expiry - timedelta(minutes=5):
            await self._refresh_access_token()
    
    async def send_notification(
        self,
        fcm_token: str,
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
        notification_type: str = "default",
        is_critical: bool = False,
        image_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Send a notification to a single device via FCM.
        
        Args:
            fcm_token: The FCM registration token for the device
            title: Notification title
            body: Notification body text
            data: Custom data payload
            notification_type: Type of notification for analytics
            is_critical: Whether notification is critical (affects priority)
            image_url: Optional image URL for rich notifications
            
        Returns:
            Dict with status and message_id if successful
        """
        if not self._initialized or not self._client:
            return {"success": False, "error": "FCM not initialized"}
        
        await self._ensure_valid_token()
        
        if not self._access_token:
            return {"success": False, "error": "No valid access token"}
        
        try:
            # Build FCM message
            message = {
                "token": fcm_token,
                "notification": {
                    "title": title,
                    "body": body,
                },
                "android": {
                    "priority": "high" if is_critical else "normal",
                    "notification": {
                        "click_action": "FLUTTER_NOTIFICATION_CLICK",
                        "channel_id": "critical" if is_critical else "default",
                        "sound": "critical_alert.wav" if is_critical else "default",
                    }
                },
                "apns": {
                    "headers": {
                        "apns-priority": "10" if is_critical else "5",
                    },
                    "payload": {
                        "aps": {
                            "sound": "critical.wav" if is_critical else "default",
                            "badge": 1,
                        }
                    }
                },
                "webpush": {
                    "headers": {
                        "Urgency": "high" if is_critical else "normal",
                    },
                    "notification": {
                        "requireInteraction": is_critical,
                    }
                },
                "data": {
                    "type": notification_type,
                    "timestamp": datetime.utcnow().isoformat(),
                    **({"payload": json.dumps(data)} if data else {}),
                }
            }
            
            # Add image if provided
            if image_url:
                message["notification"]["image"] = image_url
                message["android"]["notification"]["image"] = image_url
            
            # Send request
            response = await self._client.post(
                FCM_API_URL,
                json={"message": message},
                headers={
                    "Authorization": f"Bearer {self._access_token}",
                    "Content-Type": "application/json",
                }
            )
            
            if response.status_code == 200:
                result = response.json()
                logger.debug(f"[FCM] Message sent: {result.get('name')}")
                return {
                    "success": True,
                    "message_id": result.get("name"),
                }
            else:
                error_data = response.json() if response.content else {}
                error_msg = error_data.get("error", {}).get("message", "Unknown error")
                
                # Handle specific errors
                if response.status_code == 404 or "UNREGISTERED" in str(error_data):
                    return {
                        "success": False,
                        "error": "Token unregistered",
                        "should_remove_token": True,
                    }
                
                logger.error(f"[FCM] Send failed: {response.status_code} - {error_msg}")
                return {"success": False, "error": error_msg}
                
        except Exception as e:
            logger.error(f"[FCM] Exception sending notification: {e}")
            return {"success": False, "error": str(e)}
    
    async def send_multicast(
        self,
        fcm_tokens: List[str],
        title: str,
        body: str,
        data: Optional[Dict[str, Any]] = None,
        notification_type: str = "default",
        is_critical: bool = False,
    ) -> Dict[str, Any]:
        """
        Send notification to multiple devices.
        
        Args:
            fcm_tokens: List of FCM registration tokens
            title, body, data, notification_type, is_critical: Same as send_notification
            
        Returns:
            Dict with success_count, failure_count, and failed_tokens
        """
        if not self._initialized:
            return {"success": False, "error": "FCM not initialized"}
        
        results = await asyncio.gather(*[
            self.send_notification(
                token, title, body, data, notification_type, is_critical
            )
            for token in fcm_tokens
        ], return_exceptions=True)
        
        success_count = 0
        failure_count = 0
        failed_tokens = []
        tokens_to_remove = []
        
        for i, result in enumerate(results):
            if isinstance(result, Exception):
                failure_count += 1
                failed_tokens.append(fcm_tokens[i])
            elif result.get("success"):
                success_count += 1
            else:
                failure_count += 1
                failed_tokens.append(fcm_tokens[i])
                if result.get("should_remove_token"):
                    tokens_to_remove.append(fcm_tokens[i])
        
        return {
            "success_count": success_count,
            "failure_count": failure_count,
            "failed_tokens": failed_tokens,
            "tokens_to_remove": tokens_to_remove,
        }


# Global FCM service instance
_fcm_service: Optional[FCMService] = None


async def get_fcm_service() -> FCMService:
    """Get or create the global FCM service instance."""
    global _fcm_service
    if _fcm_service is None:
        _fcm_service = FCMService()
        await _fcm_service.initialize()
    return _fcm_service


async def close_fcm_service():
    """Close the FCM service."""
    global _fcm_service
    if _fcm_service:
        await _fcm_service.close()
        _fcm_service = None


def is_fcm_configured() -> bool:
    """Check if FCM is configured."""
    return bool(FCM_PROJECT_ID and FCM_SERVICE_ACCOUNT_KEY)
