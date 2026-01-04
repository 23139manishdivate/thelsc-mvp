from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from ..database import get_db
from ..utils.auth import get_current_user
from ..utils.timezone import get_ist_now
from ..models import User, PushSubscription
from ..schemas import PushSubscriptionCreate, PushSubscriptionResponse
from typing import List
import os

router = APIRouter(
    prefix="/push",
    tags=["push"]
)

# VAPID Configuration
# Handle escaped newlines in private key from .env file
_vapid_private_key_raw = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_PRIVATE_KEY = _vapid_private_key_raw.replace("\\n", "\n") if _vapid_private_key_raw else None
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY")
VAPID_CLAIMS_EMAIL = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")


@router.post("/subscribe", response_model=PushSubscriptionResponse)
async def subscribe_to_push(
    subscription: PushSubscriptionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Store push notification subscription for the current user.
    
    A user can have multiple subscriptions (multiple devices/browsers).
    """
    import logging
    logger = logging.getLogger(__name__)
    
    try:
        logger.info(f"[Push] Subscribe request for user {current_user.id}, endpoint: {subscription.endpoint[:50]}...")
        
        # Check if subscription already exists for this user and endpoint
        existing_result = await db.execute(
            select(PushSubscription).where(
                PushSubscription.user_id == current_user.id,
                PushSubscription.endpoint == subscription.endpoint
            )
        )
        existing = existing_result.scalar_one_or_none()
        
        if existing:
            # Update existing subscription keys
            logger.info(f"[Push] Updating existing subscription for user {current_user.id}")
            existing.p256dh_key = subscription.keys.p256dh
            existing.auth_key = subscription.keys.auth
            existing.last_used_at = get_ist_now()
            # Update FCM token and device type if provided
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
            # Create new subscription
            logger.info(f"[Push] Creating new subscription for user {current_user.id}")
            new_subscription = PushSubscription(
                user_id=current_user.id,
                endpoint=subscription.endpoint,
                p256dh_key=subscription.keys.p256dh,
                auth_key=subscription.keys.auth,
                fcm_token=subscription.fcm_token,
                device_type=subscription.device_type
            )
            db.add(new_subscription)
            await db.commit()
            await db.refresh(new_subscription)
            
            logger.info(f"[Push] Successfully created subscription {new_subscription.id} for user {current_user.id}")
            return PushSubscriptionResponse(
                id=new_subscription.id,
                endpoint=new_subscription.endpoint,
                created_at=new_subscription.created_at,
                last_used_at=new_subscription.last_used_at
            )
            
    except Exception as e:
        # Rollback on any error
        await db.rollback()
        import traceback
        logger.error(f"[Push] Failed to store subscription for user {current_user.id}: {type(e).__name__}: {e}")
        logger.error(f"[Push] Traceback: {traceback.format_exc()}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to store push subscription: {str(e)}"
        )


from pydantic import BaseModel

class FCMTokenUpdate(BaseModel):
    endpoint: str
    fcm_token: str


@router.patch("/update-fcm-token")
async def update_fcm_token(
    data: FCMTokenUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Update FCM token for an existing push subscription.
    This is called in background after the VAPID subscription is registered.
    """
    try:
        # Find the subscription by endpoint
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
        
        # Update FCM token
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
    """Get all push subscriptions for the current user."""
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
    """Remove all push subscriptions for the current user."""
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
    """Remove a specific push subscription by endpoint."""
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
    """Get the VAPID public key for push subscription."""
    if not VAPID_PUBLIC_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Push notifications not configured. VAPID_PUBLIC_KEY not set."
        )
    
    return {"public_key": VAPID_PUBLIC_KEY}
