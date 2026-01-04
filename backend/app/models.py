from sqlalchemy import Column, String, Boolean, Integer, ForeignKey, Enum, Text, Numeric, DateTime, JSON, Date, Index, UniqueConstraint
from sqlalchemy.orm import relationship
import uuid
import datetime
from .database import Base, DATABASE_URL
import os

# Detect database type from URL
db_url = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")
is_postgres = 'postgresql' in db_url or 'asyncpg' in db_url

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
from .utils.timezone import get_ist_now

# ==================== ENUMS ====================

# Order status enum - extended to support distinct cancellation types
# NOTE: 'cancelled' is kept for backwards compatibility with legacy data
ORDER_STATUS_ENUM = Enum(
    'pending',              # Customer placed order, awaiting vendor response
    'accepted',             # Vendor accepted the order
    'delivered',            # Vendor marked as delivered
    'cancelled',            # LEGACY: Old cancelled status (kept for DB compatibility)
    'cancelled_by_customer', # Customer cancelled before cutoff
    'cancelled_by_vendor',   # Vendor cancelled with reason
    name='order_status_v2',
    create_constraint=True,
    native_enum=False
)

# Notification types enum - comprehensive for all business events
NOTIFICATION_TYPE_ENUM = Enum(
    # Order Lifecycle - Customer Recipients
    'order_accepted',              # Vendor accepted customer's order
    'order_delivered',             # Vendor marked order as delivered
    'order_cancelled_by_vendor',   # Vendor cancelled (includes reason) - CRITICAL
    
    # Order Lifecycle - Vendor Recipients
    'new_order',                   # Customer placed new order - CRITICAL
    'order_cancelled_by_customer', # Customer cancelled their order
    
    # Availability - Customer Recipients
    'vendor_unavailable_lunch',    # Affects existing lunch order
    'vendor_unavailable_dinner',   # Affects existing dinner order
    'vendor_unavailable_full_day', # Affects existing order(s)
    
    # System
    'system_announcement',         # Platform-wide announcements
    'welcome',                     # New user welcome message
    
    # Legacy support
    'order_update',                # Generic order update (deprecated)
    'system',                      # Generic system message (deprecated)
    
    name='notification_type_v2',
    create_constraint=True,
    native_enum=False
)

# Critical notification types that cannot be opted out
CRITICAL_NOTIFICATION_TYPES = {
    'order_cancelled_by_vendor',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
}

class User(Base):
    __tablename__ = "users"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    clerk_id = Column(String, unique=True, index=True, nullable=True)  # Clerk user ID
    phone = Column(String, unique=True, index=True, nullable=True)  # Nullable for Clerk users
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=True)  # Nullable for Clerk users (no password)
    role = Column(Enum('vendor', 'customer', name='user_roles', create_constraint=True, native_enum=False), nullable=False)
    name = Column(String, nullable=False)

    vendor_profile = relationship("Vendor", back_populates="user", uselist=False)
    customer_profile = relationship("CustomerProfile", back_populates="user", uselist=False)

class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    business_name = Column(String, nullable=False)
    address = Column(Text, nullable=False)
    service_areas = Column(ArrayType(), nullable=True)
    is_active = Column(Boolean, default=True)
    lunch_cutoff_time = Column(String, nullable=True)  # Format: "HH:MM" (24-hour)
    dinner_cutoff_time = Column(String, nullable=True)  # Format: "HH:MM" (24-hour)

    user = relationship("User", back_populates="vendor_profile")
    menu_items = relationship("MenuItem", back_populates="vendor")
    orders = relationship("Order", back_populates="vendor")

class MenuItem(Base):
    __tablename__ = "menu_items"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False)
    item_name = Column(String, nullable=False)
    price = Column(Numeric(10, 2), nullable=False)
    description = Column(String, nullable=True)
    is_available = Column(Boolean, default=True)

    vendor = relationship("Vendor", back_populates="menu_items")

class CustomerProfile(Base):
    __tablename__ = "customer_profiles"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    current_address = Column(Text, nullable=False)
    default_vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=True)

    user = relationship("User", back_populates="customer_profile")
    default_vendor = relationship("Vendor")

class Order(Base):
    __tablename__ = "orders"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    customer_id = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False)
    # Extended status enum with distinct cancellation types
    status = Column(ORDER_STATUS_ENUM, default='pending')
    total_amount = Column(Numeric(10, 2), nullable=False)
    order_date = Column(DateTime, default=get_ist_now)
    meal_type = Column(Enum('lunch', 'dinner', name='meal_types', create_constraint=True, native_enum=False), nullable=False)
    customer_address = Column(Text, nullable=True)  # Delivery address for the order
    
    # Cancellation tracking fields
    cancellation_reason = Column(Text, nullable=True)  # Required when vendor cancels
    cancelled_by = Column(UUIDType, ForeignKey("users.id"), nullable=True)  # Who initiated cancellation
    cancelled_at = Column(DateTime, nullable=True)  # When cancellation occurred

    customer = relationship("User", foreign_keys=[customer_id])
    cancelled_by_user = relationship("User", foreign_keys=[cancelled_by])
    vendor = relationship("Vendor", back_populates="orders")
    items = relationship("OrderItem", back_populates="order")

class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    order_id = Column(UUIDType, ForeignKey("orders.id"), nullable=False)
    menu_item_id = Column(UUIDType, ForeignKey("menu_items.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    price_at_time = Column(Numeric(10, 2), nullable=False)

    order = relationship("Order", back_populates="items")
    menu_item = relationship("MenuItem")

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    
    # Enhanced notification fields
    type = Column(NOTIFICATION_TYPE_ENUM, nullable=False)
    title = Column(String, nullable=True)  # Localization key or direct title
    message = Column(String, nullable=False)  # Body text (kept as 'message' for backwards compat)
    data = Column(JSON, nullable=True)  # Structured payload for context
    
    # Status tracking
    is_read = Column(Boolean, default=False)
    is_critical = Column(Boolean, default=False)  # Cannot be opted out
    created_at = Column(DateTime, default=get_ist_now)
    read_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="notifications")
    
    # Composite indexes for efficient querying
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
    """Tracks vendor availability for specific dates and meal types.
    
    If no record exists for a date, vendor is available by default.
    """
    __tablename__ = "vendor_availability"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)  # The specific date
    lunch_available = Column(Boolean, default=True)
    dinner_available = Column(Boolean, default=True)
    created_at = Column(DateTime, default=get_ist_now)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now)

    vendor = relationship("Vendor", backref="availability_records")
    
    __table_args__ = (
        UniqueConstraint('vendor_id', 'date', name='uix_vendor_date'),
        # Custom index name to avoid clashing with the auto-created column index
        Index('ix_vendor_availability_vendor_date', 'vendor_id', 'date'),
    )


class NotificationPreference(Base):
    """User preferences for notification delivery.
    
    Stores per-user and per-notification-type preferences for both
    push and in-app notification channels.
    """
    __tablename__ = "notification_preferences"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, unique=True, index=True)
    push_enabled = Column(Boolean, default=True)  # Global push toggle
    in_app_enabled = Column(Boolean, default=True)  # Global in-app toggle
    preferences = Column(JSON, nullable=True)  # Per-type preferences
    created_at = Column(DateTime, default=get_ist_now)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now)

    user = relationship("User", backref="notification_preferences")
    
    # Example preferences JSON structure:
    # {
    #   "order_accepted": { "push": true, "in_app": true },
    #   "order_delivered": { "push": true, "in_app": true },
    #   "system_announcement": { "push": false, "in_app": true }
    # }


class ScheduledNotification(Base):
    """
    Vendor-scheduled notifications for announcements and campaigns.
    
    Features:
    - Schedule future notifications
    - A/B testing with variants
    - Target specific customer segments
    - Track delivery and engagement
    """
    __tablename__ = "scheduled_notifications"
    
    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, index=True)
    
    # Content
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    image_url = Column(Text, nullable=True)  # Rich media image
    action_url = Column(Text, nullable=True)  # Deep link on click
    
    # A/B Testing
    variant_name = Column(String(50), nullable=True)  # 'A', 'B', 'control'
    ab_test_group_id = Column(UUIDType, nullable=True)  # Groups related variants
    
    # Scheduling
    scheduled_at = Column(DateTime, nullable=False, index=True)
    status = Column(Enum('pending', 'sending', 'sent', 'cancelled', 'failed', 
                         name='scheduled_notification_status', 
                         create_constraint=True, native_enum=False), 
                   default='pending')
    
    # Targeting
    target_audience = Column(Enum('all_customers', 'active_customers', 'new_customers', 
                                   'inactive_customers', 'specific_customers',
                                   name='notification_target_audience',
                                   create_constraint=True, native_enum=False),
                            default='all_customers')
    target_customer_ids = Column(JSON, nullable=True)  # For specific_customers
    
    # Delivery tracking
    sent_count = Column(Integer, default=0)
    delivered_count = Column(Integer, default=0)
    clicked_count = Column(Integer, default=0)
    dismissed_count = Column(Integer, default=0)
    
    # Metadata
    created_at = Column(DateTime, default=get_ist_now)
    sent_at = Column(DateTime, nullable=True)
    created_by = Column(UUIDType, ForeignKey("users.id"), nullable=False)
    
    # Relationships
    vendor = relationship("Vendor", backref="scheduled_notifications")
    creator = relationship("User", foreign_keys=[created_by])
    
    __table_args__ = (
        Index('ix_scheduled_notifications_vendor_status', 'vendor_id', 'status'),
        Index('ix_scheduled_notifications_scheduled_at', 'scheduled_at', 'status'),
    )

class PushSubscription(Base):
    """Stores web push notification subscriptions for users.
    
    Each user can have multiple subscriptions (multiple devices/browsers).
    Supports both VAPID (web push) and FCM (Firebase) tokens.
    """
    __tablename__ = "push_subscriptions"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=False, index=True)
    endpoint = Column(Text, nullable=False)
    p256dh_key = Column(Text, nullable=False)
    auth_key = Column(Text, nullable=False)
    fcm_token = Column(Text, nullable=True)  # Firebase Cloud Messaging token
    device_type = Column(String(20), nullable=True)  # 'android', 'ios', 'web', 'desktop'
    user_agent = Column(Text, nullable=True)  # For debugging
    created_at = Column(DateTime, default=get_ist_now)
    last_used_at = Column(DateTime, nullable=True)

    user = relationship("User", backref="push_subscriptions")
    
    __table_args__ = (
        UniqueConstraint('user_id', 'endpoint', name='uix_user_endpoint'),
    )


# Add back_populates to User model
User.notifications = relationship("Notification", back_populates="user", order_by="desc(Notification.created_at)")
