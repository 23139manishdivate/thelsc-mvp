from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    Enum,
    UniqueConstraint,
)

from src.core.database import Base
from src.shared.models import UUIDType, uuid_default
from src.shared.timezone import get_ist_now


WEBHOOK_EVENT_STATUS_ENUM = Enum(
    "pending",
    "processed",
    "failed",
    "ignored",
    name="wa_webhook_event_status",
    create_constraint=True,
    native_enum=False,
)

CONVERSATION_ROLE_ENUM = Enum(
    "customer",
    "vendor",
    name="wa_conversation_role",
    create_constraint=True,
    native_enum=False,
)

CUSTOMER_STATE_ENUM = Enum(
    "unknown",
    "awaiting_pincode",
    "awaiting_vendor_selection",
    "awaiting_address",
    "awaiting_vendor_email",
    "awaiting_vendor_password",
    "ready",
    "browsing_menu",
    "confirming_order",
    "pending_payment",
    "switching_vendor",
    name="wa_customer_state",
    create_constraint=True,
    native_enum=False,
)

VENDOR_STATE_ENUM = Enum(
    "idle",
    "ready_for_orders",
    "reviewing_batch",
    "dispatching",
    "paused",
    name="wa_vendor_state",
    create_constraint=True,
    native_enum=False,
)

MESSAGE_DIRECTION_ENUM = Enum(
    "inbound",
    "outbound",
    name="wa_message_direction",
    create_constraint=True,
    native_enum=False,
)

MESSAGE_STATUS_ENUM = Enum(
    "queued",
    "sent",
    "delivered",
    "read",
    "failed",
    "received",
    name="wa_message_status",
    create_constraint=True,
    native_enum=False,
)


class WhatsAppWebhookEvent(Base):
    __tablename__ = "wa_webhook_events"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    provider = Column(String(32), nullable=False, default="meta")
    meta_object = Column(String(64), nullable=True, index=True)
    event_type = Column(String(64), nullable=False, default="unknown")
    dedupe_key = Column(String(255), nullable=True, unique=True, index=True)
    meta_message_id = Column(String(255), nullable=True, index=True)
    payload = Column(JSON, nullable=False)
    headers = Column(JSON, nullable=True)
    signature_valid = Column(Boolean, nullable=True)
    status = Column(WEBHOOK_EVENT_STATUS_ENUM, nullable=False, default="pending", index=True)
    received_at = Column(DateTime, default=get_ist_now, nullable=False, index=True)
    processed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)

    __table_args__ = (
        Index("ix_wa_webhook_events_status_received", "status", "received_at"),
    )


class WhatsAppCustomerMapping(Base):
    __tablename__ = "wa_customer_mapping"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    phone_number = Column(String(32), nullable=False, unique=True, index=True)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=True, index=True)
    customer_profile_id = Column(UUIDType, ForeignKey("customer_profiles.id"), nullable=True, index=True)
    default_vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=True, index=True)
    current_pincode = Column(String(12), nullable=True, index=True)
    onboarding_completed = Column(Boolean, nullable=False, default=False)
    opt_in_status = Column(String(32), nullable=False, default="unknown", index=True)
    last_inbound_at = Column(DateTime, nullable=True, index=True)
    last_outbound_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=get_ist_now, nullable=False)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now, nullable=False)


class WhatsAppVendorProfile(Base):
    __tablename__ = "wa_vendor_profiles"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=False, unique=True, index=True)
    phone_number = Column(String(32), nullable=False, unique=True, index=True)
    display_name = Column(String(255), nullable=True)
    is_verified = Column(Boolean, nullable=False, default=False, index=True)
    is_active = Column(Boolean, nullable=False, default=True, index=True)
    last_inbound_at = Column(DateTime, nullable=True, index=True)
    last_outbound_at = Column(DateTime, nullable=True)
    day_opened_on = Column(Date, nullable=True, index=True)
    current_state = Column(VENDOR_STATE_ENUM, nullable=False, default="idle", index=True)
    metadata_json = Column("metadata", JSON, nullable=True)
    created_at = Column(DateTime, default=get_ist_now, nullable=False)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now, nullable=False)


class WhatsAppConversation(Base):
    __tablename__ = "wa_conversations"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    phone_number = Column(String(32), nullable=False, index=True)
    role = Column(CONVERSATION_ROLE_ENUM, nullable=False, index=True)
    customer_mapping_id = Column(UUIDType, ForeignKey("wa_customer_mapping.id"), nullable=True, index=True)
    vendor_profile_id = Column(UUIDType, ForeignKey("wa_vendor_profiles.id"), nullable=True, index=True)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=True, index=True)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=True, index=True)
    customer_state = Column(CUSTOMER_STATE_ENUM, nullable=True, index=True)
    vendor_state = Column(VENDOR_STATE_ENUM, nullable=True, index=True)
    active_order_id = Column(UUIDType, ForeignKey("orders.id"), nullable=True, index=True)
    pending_action = Column(String(128), nullable=True)
    cart_snapshot = Column(JSON, nullable=True)
    context_payload = Column(JSON, nullable=True)
    service_window_open_until = Column(DateTime, nullable=True, index=True)
    last_message_at = Column(DateTime, nullable=True, index=True)
    last_inbound_message_id = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=get_ist_now, nullable=False)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now, nullable=False)

    __table_args__ = (
        UniqueConstraint("phone_number", "role", name="uix_wa_conversations_phone_role"),
        Index("ix_wa_conversations_vendor_last_message", "vendor_id", "last_message_at"),
    )


class WhatsAppMessage(Base):
    __tablename__ = "wa_messages"

    id = Column(UUIDType, primary_key=True, default=uuid_default)
    conversation_id = Column(UUIDType, ForeignKey("wa_conversations.id"), nullable=False, index=True)
    direction = Column(MESSAGE_DIRECTION_ENUM, nullable=False, index=True)
    status = Column(MESSAGE_STATUS_ENUM, nullable=False, default="queued", index=True)
    meta_message_id = Column(String(255), nullable=True, unique=True, index=True)
    reply_to_message_id = Column(UUIDType, ForeignKey("wa_messages.id"), nullable=True, index=True)
    order_id = Column(UUIDType, ForeignKey("orders.id"), nullable=True, index=True)
    vendor_id = Column(UUIDType, ForeignKey("vendors.id"), nullable=True, index=True)
    user_id = Column(UUIDType, ForeignKey("users.id"), nullable=True, index=True)
    message_type = Column(String(64), nullable=False, default="text", index=True)
    text_body = Column(Text, nullable=True)
    interactive_payload = Column(JSON, nullable=True)
    raw_payload = Column(JSON, nullable=True)
    error_message = Column(Text, nullable=True)
    retry_count = Column(Integer, nullable=False, default=0)
    sent_at = Column(DateTime, nullable=True)
    delivered_at = Column(DateTime, nullable=True)
    read_at = Column(DateTime, nullable=True)
    received_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=get_ist_now, nullable=False, index=True)
    updated_at = Column(DateTime, default=get_ist_now, onupdate=get_ist_now, nullable=False)

    __table_args__ = (
        Index("ix_wa_messages_conversation_created", "conversation_id", "created_at"),
        Index("ix_wa_messages_vendor_status", "vendor_id", "status"),
    )
