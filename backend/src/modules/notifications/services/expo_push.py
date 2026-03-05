"""
Expo Push Notification Service

Sends push notifications to mobile devices via Expo's push service.
Coexists alongside the existing Web Push (VAPID) service for the website.

The mobile app registers tokens in the format "expo:ExponentPushToken[xxx]"
via POST /push/subscribe. This service strips the "expo:" prefix and sends
the notification through Expo's push infrastructure.
"""

import asyncio
import logging
from typing import Optional, Dict, Any, List

logger = logging.getLogger(__name__)

# Lazy-load the Expo SDK to avoid import errors if not installed
_push_client = None


def _get_push_client():
    """Lazy-initialize the Expo PushClient singleton."""
    global _push_client
    if _push_client is None:
        try:
            from exponent_server_sdk import PushClient
            _push_client = PushClient()
            logger.info("[Expo Push] PushClient initialized")
        except ImportError:
            logger.warning(
                "[Expo Push] exponent-server-sdk not installed — "
                "Expo push notifications will not be sent. "
                "Install with: pip install exponent-server-sdk"
            )
    return _push_client


async def send_expo_push(
    token: str,
    title: str,
    body: str,
    data: Optional[Dict[str, Any]] = None,
    is_critical: bool = False,
) -> Dict[str, Any]:
    """
    Send a push notification to a single Expo push token.

    Args:
        token: ExponentPushToken[xxx] format (without the "expo:" prefix)
        title: Notification title
        body: Notification body
        data: Optional data payload for tap-to-navigate
              Expected: {"order_id": "uuid", "type": "new_order" | "order_status", ...}
        is_critical: Whether this is a critical notification (affects sound/priority)

    Returns:
        Dict with "success" bool and optional "error" or "should_remove" keys
    """
    client = _get_push_client()
    if client is None:
        return {"success": False, "error": "Expo SDK not installed"}

    try:
        from exponent_server_sdk import (
            DeviceNotRegisteredError,
            PushMessage,
            PushServerError,
            PushTicketError,
        )

        message = PushMessage(
            to=token,
            title=title,
            body=body,
            data=data or {},
            sound="default",
            channel_id="orders",  # Maps to Android notification channel
            priority="high" if is_critical else "default",
        )

        # Run synchronous publish in a thread pool to avoid blocking the event loop
        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(
            None,
            lambda: client.publish(message)
        )

        # Validate the response — raises on error
        response.validate_response()

        logger.info(f"[Expo Push] Sent to {token[:40]}...")
        return {"success": True}

    except DeviceNotRegisteredError:
        # Token is invalid — device uninstalled app or revoked permission
        logger.warning(f"[Expo Push] Device not registered: {token[:40]}...")
        return {"success": False, "error": "Device not registered", "should_remove": True}

    except PushServerError as e:
        logger.error(f"[Expo Push] Server error: {e}")
        return {"success": False, "error": f"Expo server error: {e}"}

    except PushTicketError as e:
        logger.error(f"[Expo Push] Ticket error: {e}")
        return {"success": False, "error": f"Expo ticket error: {e}"}

    except Exception as e:
        logger.error(f"[Expo Push] Failed to send: {type(e).__name__}: {e}")
        return {"success": False, "error": str(e)}


async def send_expo_push_batch(
    tokens_and_messages: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Send push notifications in batch (Expo supports up to 100 at once).

    Args:
        tokens_and_messages: List of dicts with keys:
            - token: ExponentPushToken[xxx] (without "expo:" prefix)
            - title: Notification title
            - body: Notification body
            - data: Optional data payload
            - is_critical: Optional bool

    Returns:
        Dict with success_count, failure_count, and tokens_to_remove
    """
    client = _get_push_client()
    if client is None:
        return {
            "success_count": 0,
            "failure_count": len(tokens_and_messages),
            "tokens_to_remove": [],
            "error": "Expo SDK not installed",
        }

    try:
        from exponent_server_sdk import (
            DeviceNotRegisteredError,
            PushMessage,
            PushServerError,
        )

        messages = []
        for item in tokens_and_messages:
            messages.append(
                PushMessage(
                    to=item["token"],
                    title=item["title"],
                    body=item["body"],
                    data=item.get("data", {}),
                    sound="default",
                    channel_id="orders",
                    priority="high" if item.get("is_critical") else "default",
                )
            )

        # Run synchronous publish_multiple in a thread pool
        loop = asyncio.get_event_loop()
        responses = await loop.run_in_executor(
            None,
            lambda: client.publish_multiple(messages)
        )

        success_count = 0
        failure_count = 0
        tokens_to_remove = []

        for i, response in enumerate(responses):
            try:
                response.validate_response()
                success_count += 1
            except DeviceNotRegisteredError:
                failure_count += 1
                tokens_to_remove.append(tokens_and_messages[i]["token"])
                logger.warning(
                    f"[Expo Push] Device not registered: "
                    f"{tokens_and_messages[i]['token'][:40]}..."
                )
            except Exception as e:
                failure_count += 1
                logger.error(
                    f"[Expo Push] Batch item {i} failed: {e}"
                )

        logger.info(
            f"[Expo Push] Batch complete: {success_count} sent, "
            f"{failure_count} failed, {len(tokens_to_remove)} to remove"
        )

        return {
            "success_count": success_count,
            "failure_count": failure_count,
            "tokens_to_remove": tokens_to_remove,
        }

    except PushServerError as e:
        logger.error(f"[Expo Push] Batch server error: {e}")
        return {
            "success_count": 0,
            "failure_count": len(tokens_and_messages),
            "tokens_to_remove": [],
            "error": str(e),
        }

    except Exception as e:
        logger.error(f"[Expo Push] Batch failed: {type(e).__name__}: {e}")
        return {
            "success_count": 0,
            "failure_count": len(tokens_and_messages),
            "tokens_to_remove": [],
            "error": str(e),
        }


def is_expo_token(endpoint: str) -> bool:
    """
    Check if a push subscription endpoint is an Expo push token.

    The mobile app stores endpoints with the "expo:" prefix:
        expo:ExponentPushToken[xxxxxxxxxxxxxxx]

    Args:
        endpoint: The subscription endpoint string

    Returns:
        True if this is an Expo push token
    """
    return endpoint.startswith("expo:")


def extract_expo_token(endpoint: str) -> str:
    """
    Extract the actual Expo token from the prefixed endpoint.

    "expo:ExponentPushToken[xxx]" → "ExponentPushToken[xxx]"

    Args:
        endpoint: The subscription endpoint with "expo:" prefix

    Returns:
        The raw ExponentPushToken string for the Expo SDK
    """
    return endpoint.replace("expo:", "", 1)
