"""
Push Router

Moved from backend/app/routers/push.py to backend/src/modules/notifications/api/push_router.py
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from src.core.database import get_db
from src.modules.auth.dependencies import get_current_user
from src.shared.timezone import get_ist_now
from src.shared.models import User, PushSubscription
from src.shared.schemas import PushSubscriptionCreate, PushSubscriptionResponse
from typing import List
import os
from pydantic import BaseModel
import logging

router = APIRouter(
    prefix="/push",
    tags=["push"]
)

# VAPID Configuration
_vapid_private_key_raw = os.getenv("VAPID_PRIVATE_KEY", "")
_vapid_public_key_raw = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_CLAIMS_EMAIL = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")

def _prepare_vapid_private_key(raw_key: str) -> str:
    """Convert VAPID private key to the raw base64url format pywebpush needs.
    
    pywebpush expects EITHER:
    - A file path to a PEM file
    - A raw base64url-encoded 32-byte EC private key string
    
    It does NOT accept PEM strings directly. Azure stores our key in PEM
    format with literal \\n characters, so we must convert it.
    """
    if not raw_key:
        return ""
    
    key = raw_key.strip()
    
    # Handle escaped newlines from Azure (literal \\n -> actual newlines)
    key = key.replace("\\n", "\n")
    
    # Remove surrounding quotes Azure might add
    key = key.strip('"').strip("'")
    
    # If it's a PEM key, parse it and extract the raw 32-byte private scalar
    if "-----BEGIN" in key:
        try:
            from cryptography.hazmat.primitives.serialization import load_pem_private_key
            from cryptography.hazmat.primitives.asymmetric.ec import ECDSA, SECP256R1
            import base64
            
            # Ensure PEM has proper newlines
            pem_bytes = key.encode('utf-8')
            
            private_key = load_pem_private_key(pem_bytes, password=None)
            
            # Extract the raw 32-byte private number
            private_numbers = private_key.private_numbers()
            raw_bytes = private_numbers.private_value.to_bytes(32, byteorder='big')
            
            # Convert to base64url (no padding) — this is what pywebpush expects
            raw_b64url = base64.urlsafe_b64encode(raw_bytes).rstrip(b'=').decode('ascii')
            
            logging.getLogger(__name__).info(
                f"[VAPID] Converted PEM private key to raw base64url ({len(raw_b64url)} chars)"
            )
            return raw_b64url
            
        except Exception as e:
            logging.getLogger(__name__).error(f"[VAPID] Failed to parse PEM private key: {e}")
            # Fall through and return the key as-is (will likely fail in pywebpush)
            return key
    
    # For raw base64url keys, just clean up whitespace
    key = key.replace("\n", "").replace("\r", "").replace(" ", "")
    return key

def _clean_vapid_public_key(raw_key: str) -> str:
    """Clean VAPID public key from environment variable."""
    if not raw_key:
        return ""
    key = raw_key.strip()
    key = key.replace("\\n", "\n")
    key = key.strip('"').strip("'")
    # Public keys are always raw base64url strings
    key = key.replace("\n", "").replace("\r", "").replace(" ", "")
    return key

VAPID_PRIVATE_KEY = _prepare_vapid_private_key(_vapid_private_key_raw) or None
VAPID_PUBLIC_KEY = _clean_vapid_public_key(_vapid_public_key_raw) or None


@router.post("/subscribe", response_model=PushSubscriptionResponse)
async def subscribe_to_push(
    subscription: PushSubscriptionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    logger = logging.getLogger(__name__)
    
    # Capture user_id immediately to avoid session access issues
    user_id = current_user.id
    
    try:
        logger.info(f"[Push] Subscribe request for user {user_id}, endpoint: {subscription.endpoint[:50]}...")
        
        existing_result = await db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id,
                PushSubscription.endpoint == subscription.endpoint
            )
        )
        existing = existing_result.scalar_one_or_none()
        
        if existing:
            logger.info(f"[Push] Updating existing subscription for user {user_id}")
            existing.p256dh_key = subscription.keys.p256dh
            existing.auth_key = subscription.keys.auth
            existing.last_used_at = get_ist_now()
            if subscription.fcm_token:
                existing.fcm_token = subscription.fcm_token
            if subscription.device_type:
                existing.device_type = subscription.device_type
            await db.commit()
            await db.refresh(existing)
            
            return PushSubscriptionResponse(
                id=existing.id,
                endpoint=existing.endpoint,
                created_at=existing.created_at,
                last_used_at=existing.last_used_at
            )
        else:
            logger.info(f"[Push] Creating new subscription for user {user_id}")
            new_subscription = PushSubscription(
                user_id=user_id,
                endpoint=subscription.endpoint,
                p256dh_key=subscription.keys.p256dh,
                auth_key=subscription.keys.auth,
                fcm_token=subscription.fcm_token,
                device_type=subscription.device_type
            )
            db.add(new_subscription)
            await db.commit()
            await db.refresh(new_subscription)
            
            logger.info(f"[Push] Successfully created subscription {new_subscription.id} for user {user_id}")
            return PushSubscriptionResponse(
                id=new_subscription.id,
                endpoint=new_subscription.endpoint,
                created_at=new_subscription.created_at,
                last_used_at=new_subscription.last_used_at
            )
            
    except Exception as e:
        await db.rollback()
        import traceback
        logger.error(f"[Push] Failed to store subscription for user {user_id}: {type(e).__name__}: {e}")
        logger.error(f"[Push] Traceback: {traceback.format_exc()}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to store push subscription: {str(e)}"
        )


class FCMTokenUpdate(BaseModel):
    endpoint: str
    fcm_token: str


@router.patch("/update-fcm-token")
async def update_fcm_token(
    data: FCMTokenUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    try:
        result = await db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == current_user.id,
                PushSubscription.endpoint == data.endpoint
            )
        )
        subscription = result.scalar_one_or_none()
        
        if not subscription:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription not found"
            )
        
        subscription.fcm_token = data.fcm_token
        subscription.last_used_at = get_ist_now()
        await db.commit()
        
        return {"status": "updated", "message": "FCM token updated successfully"}
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update FCM token: {str(e)}"
        )


@router.get("/subscriptions", response_model=List[PushSubscriptionResponse])
async def get_subscriptions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id
        ).order_by(PushSubscription.created_at.desc())
    )
    subscriptions = result.scalars().all()
    
    return [
        PushSubscriptionResponse(
            id=sub.id,
            endpoint=sub.endpoint,
            created_at=sub.created_at,
            last_used_at=sub.last_used_at
        )
        for sub in subscriptions
    ]


@router.delete("/unsubscribe")
async def unsubscribe_all(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    try:
        await db.execute(
            delete(PushSubscription).where(
                PushSubscription.user_id == current_user.id
            )
        )
        await db.commit()
        
        return {"message": "All subscriptions removed successfully"}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to unsubscribe: {str(e)}"
        )


@router.delete("/unsubscribe/{endpoint:path}")
async def unsubscribe_endpoint(
    endpoint: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    try:
        result = await db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == current_user.id,
                PushSubscription.endpoint == endpoint
            )
        )
        subscription = result.scalar_one_or_none()
        
        if not subscription:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription not found"
            )
        
        await db.delete(subscription)
        await db.commit()
        
        return {"message": "Subscription removed successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to unsubscribe: {str(e)}"
        )

@router.get("/vapid-public-key")
async def get_vapid_public_key():
    if not VAPID_PUBLIC_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push notifications not configured. VAPID_PUBLIC_KEY not set."
        )
    
    return {"public_key": VAPID_PUBLIC_KEY}


@router.post("/test")
async def test_push_notification(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Send a test push notification to the current user.
    Returns detailed diagnostic info about every step.
    """
    logger = logging.getLogger(__name__)
    import base64
    
    # Detailed key diagnostics
    priv_key = VAPID_PRIVATE_KEY or ""
    pub_key = VAPID_PUBLIC_KEY or ""
    
    diagnostics = {
        "step": "init",
        "user_id": str(current_user.id),
        "user_email": current_user.email,
        "vapid_configured": bool(VAPID_PRIVATE_KEY and VAPID_PUBLIC_KEY),
        "vapid_claims_email": VAPID_CLAIMS_EMAIL,
        "vapid_private_key_info": {
            "is_set": bool(VAPID_PRIVATE_KEY),
            "length": len(priv_key),
            "first_10_chars": priv_key[:10] + "..." if priv_key else "EMPTY",
            "last_5_chars": "..." + priv_key[-5:] if priv_key else "EMPTY",
            "is_pem": priv_key.startswith("-----") if priv_key else False,
            "contains_newlines": "\n" in priv_key if priv_key else False,
            "contains_spaces": " " in priv_key if priv_key else False,
            "contains_backslash_n": "\\n" in priv_key if priv_key else False,
            "raw_env_length": len(_vapid_private_key_raw),
            "raw_env_first_10": _vapid_private_key_raw[:10] + "..." if _vapid_private_key_raw else "EMPTY",
        },
        "vapid_public_key_info": {
            "is_set": bool(VAPID_PUBLIC_KEY),
            "length": len(pub_key),
            "first_20_chars": pub_key[:20] + "..." if pub_key else "EMPTY",
        },
    }
    
    # Try to base64url-decode the private key to check its format
    if priv_key and not priv_key.startswith("-----"):
        try:
            # Add padding if needed
            padded = priv_key + "=" * (4 - len(priv_key) % 4) if len(priv_key) % 4 else priv_key
            decoded = base64.urlsafe_b64decode(padded)
            diagnostics["vapid_private_key_info"]["decoded_byte_length"] = len(decoded)
            diagnostics["vapid_private_key_info"]["expected_32_bytes"] = len(decoded) == 32
        except Exception as e:
            diagnostics["vapid_private_key_info"]["decode_error"] = str(e)
    
    if not VAPID_PRIVATE_KEY or not VAPID_PUBLIC_KEY:
        diagnostics["error"] = "VAPID keys not configured on backend"
        return diagnostics
    
    # Step 1: Find subscriptions
    diagnostics["step"] = "finding_subscriptions"
    result = await db.execute(
        select(PushSubscription).where(
            PushSubscription.user_id == current_user.id
        )
    )
    subscriptions = result.scalars().all()
    
    diagnostics["subscriptions_count"] = len(subscriptions)
    diagnostics["subscriptions"] = []
    
    if not subscriptions:
        diagnostics["error"] = "No push subscriptions found for this user. Browse to thelsc.in, allow notifications, and check console for '[Push] Auto-subscribed'."
        return diagnostics
    
    for sub in subscriptions:
        diagnostics["subscriptions"].append({
            "id": str(sub.id),
            "endpoint_preview": sub.endpoint[:80] + "..." if len(sub.endpoint) > 80 else sub.endpoint,
            "has_p256dh": bool(sub.p256dh_key),
            "has_auth": bool(sub.auth_key),
            "device_type": sub.device_type,
            "created_at": str(sub.created_at),
            "last_used_at": str(sub.last_used_at),
        })
    
    # Step 2: Try to send push to each subscription
    diagnostics["step"] = "sending_pushes"
    diagnostics["push_results"] = []
    
    import json
    
    test_payload = {
        "title": "🚀 Backend Push Test",
        "body": f"Real push from the backend to {current_user.email}!",
        "type": "system_announcement",
        "url": "/customer",
        "is_critical": True,
        "notification_id": "test-push-backend",
        "tag": f"test-push-{int(get_ist_now().timestamp())}",
    }
    
    for sub in subscriptions:
        push_result = {
            "subscription_id": str(sub.id),
            "endpoint_preview": sub.endpoint[:80],
            "device_type": sub.device_type,
        }
        
        # Check if Expo token
        from src.modules.notifications.services.expo_push import is_expo_token
        if is_expo_token(sub.endpoint):
            push_result["type"] = "expo"
            push_result["status"] = "skipped_expo"
            diagnostics["push_results"].append(push_result)
            continue
        
        if not sub.p256dh_key or not sub.auth_key:
            push_result["status"] = "error"
            push_result["error"] = "Missing p256dh or auth key"
            diagnostics["push_results"].append(push_result)
            continue
        
        push_result["type"] = "web_vapid"
        
        try:
            from pywebpush import webpush, WebPushException
            push_result["pywebpush_installed"] = True
        except ImportError:
            push_result["pywebpush_installed"] = False
            push_result["status"] = "error"
            push_result["error"] = "pywebpush NOT installed on server!"
            diagnostics["push_results"].append(push_result)
            continue
        
        subscription_info = {
            "endpoint": sub.endpoint,
            "keys": {
                "p256dh": sub.p256dh_key,
                "auth": sub.auth_key,
            }
        }
        
        try:
            import asyncio
            loop = asyncio.get_event_loop()
            response = await loop.run_in_executor(
                None,
                lambda: webpush(
                    subscription_info=subscription_info,
                    data=json.dumps(test_payload),
                    vapid_private_key=VAPID_PRIVATE_KEY,
                    vapid_claims={"sub": VAPID_CLAIMS_EMAIL}
                )
            )
            push_result["status"] = "success"
            push_result["http_status"] = response.status_code
            push_result["response_preview"] = str(response.text)[:200] if hasattr(response, 'text') else "OK"
            logger.info(f"[Push Test] ✅ Sent to {sub.endpoint[:50]}... HTTP {response.status_code}")
        except WebPushException as e:
            push_result["status"] = "error"
            push_result["error"] = str(e)[:300]
            if hasattr(e, 'response') and e.response is not None:
                push_result["http_status"] = e.response.status_code
                push_result["response_body"] = str(e.response.text)[:300]
                
                if e.response.status_code == 410:
                    push_result["diagnosis"] = "Subscription EXPIRED (410 Gone). User needs to re-subscribe."
                elif e.response.status_code == 401:
                    push_result["diagnosis"] = "VAPID key MISMATCH (401). The subscription was created with a different VAPID key than the backend is using."
                elif e.response.status_code == 403:
                    push_result["diagnosis"] = "VAPID auth failed (403). Check VAPID_PRIVATE_KEY format."
            logger.error(f"[Push Test] ❌ WebPushException: {e}")
        except Exception as e:
            push_result["status"] = "error"
            push_result["error"] = f"{type(e).__name__}: {str(e)[:300]}"
            logger.error(f"[Push Test] ❌ Unexpected: {type(e).__name__}: {e}")
        
        diagnostics["push_results"].append(push_result)
    
    # Summary
    success_count = sum(1 for r in diagnostics["push_results"] if r.get("status") == "success")
    diagnostics["step"] = "complete"
    diagnostics["summary"] = f"{success_count}/{len(diagnostics['push_results'])} pushes sent successfully"
    
    return diagnostics
