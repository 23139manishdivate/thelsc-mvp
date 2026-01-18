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
VAPID_PRIVATE_KEY = _vapid_private_key_raw.replace("\\n", "\n") if _vapid_private_key_raw else None
VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY")
VAPID_CLAIMS_EMAIL = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")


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
