"""
Database Models

Moved from backend/app/models.py to backend/src/shared/models.py
"""

from sqlalchemy import Column, String, Boolean, Integer, ForeignKey, Enum, Text, Numeric, DateTime, JSON, Date, Index, UniqueConstraint
from sqlalchemy.orm import relationship
import uuid
import os

from src.core.database import Base

# Detect database type from URL
db_url = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")
is_postgres = 'postgres' in db_url or 'postgresql' in db_url or 'asyncpg' in db_url

if is_postgres:
    from sqlalchemy.dialects.postgresql import UUID, ARRAY
    UUIDType = UUID(as_uuid=True)
    def uuid_default():
        return uuid.uuid4()
    ArrayType = lambda: ARRAY(String)
else:
    # SQLite uses String for UUIDs and JSON for arrays
    UUIDType = String(36)
    def uuid_default():
        return str(uuid.uuid4())
    ArrayType = lambda: JSON

# Import timezone utility
from src.shared.timezone import get_ist_now

# ==================== ENUMS ====================

ORDER_STATUS_ENUM = Enum(
    'pending',
    'accepted',
    'preparing',
    'dispatched',
    'delivered',
    'rejected',
    'failed_delivery',
    'cancelled',
    'cancelled_by_customer',
    'cancelled_by_vendor',
    name='order_status_v2',
    create_constraint=True,
    native_enum=False
)

NOTIFICATION_TYPE_ENUM = Enum(
    'order_accepted',
    'order_preparing',
    'order_dispatched',
    'order_delivered',
    'order_rejected',
    'order_failed_delivery',
    'order_cancelled_by_vendor',
    'new_order',
    'order_cancelled_by_customer',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
    'system_announcement',
    'welcome',
    'order_update',
    'system',
    name='notification_type_v2',
    create_constraint=True,
    native_enum=False
)

CRITICAL_NOTIFICATION_TYPES = {
    'order_cancelled_by_vendor',
    'order_rejected',
    'order_failed_delivery',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
}


class User(Base):
    __tablename__ = "users"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    clerk_id = Column(String, unique=True, index=True, nullable=True)
    phone = Column(String, unique=True, index=True, nullable=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=True)
    role = Column(Enum('vendor', 'customer', name='user_roles', create_constraint=True, native_enum=False), nullable=False)
    name = Column(String, nullable=False)

    vendor_profile = relationship("Vendor", back_populates="user", uselist=False)
    customer_profile = relationship("CustomerProfile", back_populates="user", uselist=False)


class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    business_name = Column(String, nullable=False)
    address = Column(Text, nullable=False)
    service_areas = Column(ArrayType(), nullable=True)
    is_active = Column(Boolean, default=True, index=True)
    lunch_cutoff_time = Column(String, nullable=True)
    dinner_cutoff_time = Column(String, nullable=True)

    user = relationship("User", back_populates="vendor_profile")
    menu_items = relationship("MenuItem", back_populates="vendor")
    orders = relationship("Order", back_populates="vendor")


class MenuItem(Base):
    __tablename__ = "menu_items"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, index=True)
    item_name = Column(String, nullable=False)
    price = Column(Numeric(10, 2), nullable=False)
    description = Column(String, nullable=True)
    is_available = Column(Boolean, default=True, index=True)

    vendor = relationship("Vendor", back_populates="menu_items")
    
    __table_args__ = (
        Index('ix_menu_items_vendor_available', 'vendor_id', 'is_available'),
    )


class CustomerProfile(Base):
    __tablename__ = "customer_profiles"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, unique=True, index=True)
    current_address = Column(Text, nullable=False)
    default_vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=True, index=True)

    user = relationship("User", back_populates="customer_profile")
    default_vendor = relationship("Vendor")


class Order(Base):
    __tablename__ = "orders"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    customer_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, index=True)
    status = Column(ORDER_STATUS_ENUM, default='pending', index=True)
    total_amount = Column(Numeric(10, 2), nullable=False)
    order_date = Column(DateTime, default=get_ist_now, index=True)
    meal_type = Column(Enum('lunch', 'dinner', name='meal_types', create_constraint=True, native_enum=False), nullable=False)
    customer_address = Column(Text, nullable=True)
    
    cancellation_reason = Column(Text, nullable=True)
    cancelled_by = Column(UUIDType, ForeignKey("users.id"), nullable=True)
    cancelled_at = Column(DateTime, nullable=True)

    customer = relationship("User", foreign_keys=[customer_id])
    cancelled_by_user = relationship("User", foreign_keys=[cancelled_by])
    vendor = relationship("Vendor", back_populates="orders")
    items = relationship("OrderItem", back_populates="order")
    
    __table_args__ = (
        Index('ix_orders_customer_date', 'customer_id', 'order_date'),
        Index('ix_orders_vendor_date', 'vendor_id', 'order_date'),
        Index('ix_orders_customer_vendor_status', 'customer_id', 'vendor_id', 'status'),
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    order_id = Column(UUIDType, ForeignKey("orders.id"), nullable=False, index=True)
    menu_item_id = Column(UUIDType, ForeignKey("menu_items.id"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False)
    price_at_time = Column(Numeric(10, 2), nullable=False)

    order = relationship("Order", back_populates="items")
    menu_item = relationship("MenuItem")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    
    type = Column(NOTIFICATION_TYPE_ENUM, nullable=False)
    title = Column(String, nullable=True)
    message = Column(String, nullable=False)
    data = Column(JSON, nullable=True)
    
    is_read = Column(Boolean, default=False)
    is_critical = Column(Boolean, default=False)
    created_at = Column(DateTime, default=get_ist_now)
    read_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="notifications")
    
    __table_args__ = (
        Index('ix_notifications_user_created', 'user_id', 'created_at'),
        Index('ix_notifications_user_unread', 'user_id', 'is_read'),
    )


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    token = Column(String, unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=get_ist_now)

    user = relationship("User")


class VendorAvailability(Base):
    __tablename__ = "vendor_availability"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    lunch_available = Column(Boolean, default=True)
    dinner_available = Column(Boolean, default=True)
    created_at = Column(DateTime, default=get_ist_now)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now)

    vendor = relationship("Vendor", backref="availability_records")
    
    __table_args__ = (
        UniqueConstraint('vendor_id', 'date', name='uix_vendor_date'),
        Index('ix_vendor_availability_vendor_date', 'vendor_id', 'date'),
    )


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, unique=True, index=True)
    push_enabled = Column(Boolean, default=True)
    in_app_enabled = Column(Boolean, default=True)
    preferences = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=get_ist_now)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now)

    user = relationship("User", backref="notification_preferences")


class ScheduledNotification(Base):
    __tablename__ = "scheduled_notifications"
    
    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, index=True)
    
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    image_url = Column(Text, nullable=True)
    action_url = Column(Text, nullable=True)
    
    variant_name = Column(String(50), nullable=True)
    ab_test_group_id = Column(UUIDType, nullable=True)
    
    scheduled_at = Column(DateTime, nullable=False, index=True)
    status = Column(Enum('pending', 'sending', 'sent', 'cancelled', 'failed', 
                         name='scheduled_notification_status', 
                         create_constraint=True, native_enum=False), 
                   default='pending')
    
    target_audience = Column(Enum('all_customers', 'active_customers', 'new_customers', 
                                   'inactive_customers', 'specific_customers',
                                   name='notification_target_audience',
                                   create_constraint=True, native_enum=False),
                            default='all_customers')
    target_customer_ids = Column(JSON, nullable=True)
    
    sent_count = Column(Integer, default=0)
    delivered_count = Column(Integer, default=0)
    clicked_count = Column(Integer, default=0)
    dismissed_count = Column(Integer, default=0)
    
    created_at = Column(DateTime, default=get_ist_now)
    sent_at = Column(DateTime, nullable=True)
    created_by = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    
    vendor = relationship("Vendor", backref="scheduled_notifications")
    creator = relationship("User", foreign_keys=[created_by])
    
    __table_args__ = (
        Index('ix_scheduled_notifications_vendor_status', 'vendor_id', 'status'),
        Index('ix_scheduled_notifications_scheduled_status', 'scheduled_at', 'status'),
    )


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    endpoint = Column(Text, nullable=False)
    p256dh_key = Column(Text, nullable=False)
    auth_key = Column(Text, nullable=False)
    fcm_token = Column(Text, nullable=True)
    device_type = Column(String(20), nullable=True)
    user_agent = Column(Text, nullable=True)
    created_at = Column(DateTime, default=get_ist_now)
    last_used_at = Column(DateTime, nullable=True)

    user = relationship("User", backref="push_subscriptions")
    
    __table_args__ = (
        UniqueConstraint('user_id', 'endpoint', name='uix_user_endpoint'),
    )


# Add back_populates to User model
User.notifications = relationship("Notification", back_populates="user", order_by="desc(Notification.created_at)")
