from decimal import Decimal
from typing import Optional
from uuid import UUID
import uuid

from sqlalchemy import cast, func, select, String
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.whatsapp.models import (
    WhatsAppConversation,
    WhatsAppCustomerMapping,
    WhatsAppVendorProfile,
)
from src.modules.whatsapp.schemas import CanonicalInboundMessage, OutboundMessageIntent
from src.modules.whatsapp.services.routing_engine import detect_customer_intent
from src.shared.models import CustomerProfile, MenuItem, Order, OrderItem, User, Vendor, VendorAvailability, is_postgres
from src.shared.schemas import OrderCreate, OrderItemCreate
from sqlalchemy.orm import selectinload as _selectinload
from src.shared.timezone import get_ist_now


def _extract_digits(text: Optional[str]) -> str:
    return "".join(ch for ch in (text or "") if ch.isdigit())


def _coerce_vendor_id(vendor_id: str):
    return UUID(vendor_id) if is_postgres else vendor_id


def _interactive_customer_action(inbound: CanonicalInboundMessage) -> Optional[str]:
    if inbound.message_type not in {"interactive_button", "interactive_list"}:
        return None
    return inbound.interactive_id or inbound.interactive_title


def _selection_digits(inbound: CanonicalInboundMessage, text: str) -> str:
    action = _interactive_customer_action(inbound) or ""
    if action.startswith("vendor_select:"):
        return action.split(":", 1)[1]
    if action.startswith("menu_select:"):
        return action.split(":", 1)[1]
    return _extract_digits(text)


def _meal_choice_from_action(action: Optional[str]) -> Optional[str]:
    if action in {"meal_choice:lunch", "meal_choice:dinner"}:
        return action.split(":", 1)[1]
    return None


def _vendor_list_intent(*, text_body: str, vendors: list[dict], button_text: str) -> OutboundMessageIntent:
    return OutboundMessageIntent(
        text_body=text_body,
        message_type="interactive_list",
        interactive_payload={
            "button_text": button_text,
            "sections": [
                {
                    "title": "Available kitchens",
                    "rows": [
                        {
                            "id": f"vendor_select:{option['index']}",
                            "title": option["business_name"][:24],
                            "description": f"Reply option {option['index']}",
                        }
                        for option in vendors[:10]
                    ],
                }
            ],
        },
    )


def _customer_home_buttons(selected_vendor_name: str) -> OutboundMessageIntent:
    return OutboundMessageIntent(
        text_body=f"{selected_vendor_name} is now your default vendor. Choose what you want next.",
        message_type="interactive_button",
        interactive_payload={
            "buttons": [
                {"id": "show_menu", "title": "Show Menu"},
                {"id": "my_bill", "title": "My Bill"},
                {"id": "change_vendor", "title": "Change Vendor"},
            ]
        },
    )


def _build_customer_help_intent(selected_vendor_name: str = "") -> OutboundMessageIntent:
    vendor_line = f"Current vendor: {selected_vendor_name}\n\n" if selected_vendor_name else ""
    return OutboundMessageIntent(
        text_body=(
            "Help - Available Commands\n\n"
            f"{vendor_line}"
            "• *MENU* — Browse today's menu \u0026 place orders\n"
            "• *BILL* — View your bill summary (today + all-time)\n"
            "• *STATUS* — Check your latest order status\n"
            "• *CANCEL* — Cancel your latest pending order\n"
            "• *CHANGE VENDOR* — Switch to a different kitchen\n"
            "• *HELP* — Show this help message\n\n"
            "How to order:\n"
            "1. Type MENU to see available items\n"
            "2. Tap on an item to select it\n"
            "3. Choose Lunch or Dinner slot\n"
            "4. Your order is placed successfully\n\n"
            "Need support? Contact us at support@thelsc.in"
        )
    )


async def _discover_vendors_for_pincode(db: AsyncSession, pincode: str) -> list[Vendor]:
    query = select(Vendor).where(Vendor.is_active == True)
    if is_postgres:
        query = query.where(Vendor.service_areas.any(pincode))
    else:
        query = query.where(cast(Vendor.service_areas, String).like(f'%"{pincode}"%'))

    result = await db.execute(query)
    return list(result.scalars().all())


async def _today_menu_lines(db: AsyncSession, vendor_id: str) -> list[str]:
    result = await db.execute(
        select(MenuItem).where(
            MenuItem.vendor_id == _coerce_vendor_id(vendor_id),
            MenuItem.is_available == True,
        )
    )
    items = result.scalars().all()
    return [f"{idx}. {item.item_name} - Rs {item.price}" for idx, item in enumerate(items[:10], start=1)]


async def _today_menu_options(db: AsyncSession, vendor_id: str) -> list[dict]:
    result = await db.execute(
        select(MenuItem).where(
            MenuItem.vendor_id == _coerce_vendor_id(vendor_id),
            MenuItem.is_available == True,
        )
    )
    items = result.scalars().all()
    return [
        {
            "index": idx,
            "menu_item_id": str(item.id),
            "item_name": item.item_name,
            "price": str(item.price),
        }
        for idx, item in enumerate(items[:10], start=1)
    ]


def _menu_list_intent(*, text_body: str, items: list[dict]) -> OutboundMessageIntent:
    return OutboundMessageIntent(
        text_body=text_body,
        message_type="interactive_list",
        interactive_payload={
            "button_text": "Choose item",
            "sections": [
                {
                    "title": "Today's menu",
                    "rows": [
                        {
                            "id": f"menu_select:{option['index']}",
                            "title": option["item_name"][:24],
                            "description": f"Rs {option['price']}",
                        }
                        for option in items[:10]
                    ],
                }
            ],
        },
    )


def _meal_choice_intent(
    item_name: str,
    price: str,
    *,
    lunch_ok: bool = True,
    dinner_ok: bool = True,
) -> OutboundMessageIntent:
    buttons = []
    if lunch_ok:
        buttons.append({"id": "meal_choice:lunch", "title": "Lunch"})
    if dinner_ok:
        buttons.append({"id": "meal_choice:dinner", "title": "Dinner"})
    buttons.append({"id": "show_menu", "title": "Back to Menu"})

    slot_note = ""
    if not lunch_ok and not dinner_ok:
        slot_note = "\n\u26a0\ufe0f All slots closed for today."
    elif not lunch_ok:
        slot_note = "\n\u26a0\ufe0f Lunch orders are closed."
    elif not dinner_ok:
        slot_note = "\n\u26a0\ufe0f Dinner orders are closed."

    return OutboundMessageIntent(
        text_body=f"{item_name} selected for Rs {price}. Choose the meal slot.{slot_note}",
        message_type="interactive_button",
        interactive_payload={"buttons": buttons},
    )


async def _get_available_meal_slots(
    db: AsyncSession,
    *,
    vendor: Vendor,
    today,
) -> dict:
    """
    Returns {'lunch': bool, 'dinner': bool}.
    Checks VendorAvailability overrides first (set from website dashboard),
    then enforces cutoff times.
    """
    lunch_ok = True
    dinner_ok = True
    now = get_ist_now()

    # 1. VendorAvailability override (vendor marks day off from website)
    avail_result = await db.execute(
        select(VendorAvailability).where(
            VendorAvailability.vendor_id == vendor.id,
            VendorAvailability.date == today,
        )
    )
    avail = avail_result.scalar_one_or_none()
    if avail is not None:
        lunch_ok = avail.lunch_available
        dinner_ok = avail.dinner_available

    # 2. Cutoff time enforcement
    def _past_cutoff(cutoff_str) -> bool:
        if not cutoff_str:
            return False
        try:
            h, m = map(int, cutoff_str.split(":"))
            return now.hour > h or (now.hour == h and now.minute >= m)
        except (ValueError, AttributeError):
            return False

    if _past_cutoff(vendor.lunch_cutoff_time):
        lunch_ok = False
    if _past_cutoff(vendor.dinner_cutoff_time):
        dinner_ok = False

    return {"lunch": lunch_ok, "dinner": dinner_ok}


async def _current_bill_total(db: AsyncSession, customer_user_id: str, vendor_id: Optional[str]) -> Decimal:
    if not customer_user_id:
        return Decimal("0")

    query = select(func.coalesce(func.sum(Order.total_amount), 0)).where(
        Order.customer_id == customer_user_id,
        Order.status == "delivered",
    )
    if vendor_id:
        query = query.where(Order.vendor_id == vendor_id)

    result = await db.execute(query)
    return result.scalar() or Decimal("0")


async def _ensure_user_and_profile(
    db: AsyncSession,
    *,
    customer_mapping: WhatsAppCustomerMapping,
    phone_number: str,
) -> tuple[User, CustomerProfile]:
    """Auto-create a User and CustomerProfile for a WhatsApp-only customer."""
    if customer_mapping.user_id:
        user_result = await db.execute(select(User).where(User.id == customer_mapping.user_id))
        user = user_result.scalar_one_or_none()
        if user:
            profile_result = await db.execute(
                select(CustomerProfile).where(CustomerProfile.user_id == user.id)
            )
            profile = profile_result.scalar_one_or_none()
            if not profile:
                profile = CustomerProfile(
                    id=str(uuid.uuid4()) if not is_postgres else uuid.uuid4(),
                    user_id=user.id,
                    current_address="Address not set",
                    default_vendor_id=customer_mapping.default_vendor_id,
                )
                db.add(profile)
                await db.flush()
            return user, profile

    # --- Identity merge: check if a user already exists with this phone ---
    # Try multiple phone formats to catch web-registered users (e.g., +919876543210, 919876543210, 9876543210)
    clean_phone = phone_number.lstrip("+")
    phone_variants = [phone_number, clean_phone]
    if len(clean_phone) == 12 and clean_phone.startswith("91"):
        phone_variants.append(clean_phone[2:])            # bare 10-digit
        phone_variants.append(f"+{clean_phone}")           # +91...
    elif len(clean_phone) == 10:
        phone_variants.append(f"91{clean_phone}")          # 91...
        phone_variants.append(f"+91{clean_phone}")         # +91...

    from sqlalchemy import or_
    existing_user_result = await db.execute(
        select(User).where(
            or_(*[User.phone == variant for variant in phone_variants]),
            User.role == "customer",
        )
    )
    existing_user = existing_user_result.scalar_one_or_none()

    if existing_user:
        # Found an existing user (likely registered via website) — link them
        user = existing_user
        profile_result = await db.execute(
            select(CustomerProfile).where(CustomerProfile.user_id == user.id)
        )
        profile = profile_result.scalar_one_or_none()
        if not profile:
            profile = CustomerProfile(
                id=str(uuid.uuid4()) if not is_postgres else uuid.uuid4(),
                user_id=user.id,
                current_address="Address not set",
                default_vendor_id=customer_mapping.default_vendor_id,
            )
            db.add(profile)
            await db.flush()

        customer_mapping.user_id = user.id
        customer_mapping.customer_profile_id = profile.id
        return user, profile

    # No existing user found — auto-create User from WhatsApp phone number
    user_id = str(uuid.uuid4()) if not is_postgres else uuid.uuid4()
    user = User(
        id=user_id,
        email=f"wa_{clean_phone}@thelsc.in",
        phone=phone_number,
        name=f"WhatsApp {clean_phone[-4:]}",
        role="customer",
    )
    db.add(user)
    await db.flush()

    profile = CustomerProfile(
        id=str(uuid.uuid4()) if not is_postgres else uuid.uuid4(),
        user_id=user_id,
        current_address="Address not set",
        default_vendor_id=customer_mapping.default_vendor_id,
    )
    db.add(profile)
    await db.flush()

    customer_mapping.user_id = user_id
    customer_mapping.customer_profile_id = profile.id
    return user, profile


async def _notify_vendor_new_order(
    db: AsyncSession,
    *,
    order: Order,
    vendor: Vendor,
    customer_phone: str,
) -> list[OutboundMessageIntent]:
    """Build outbound messages to send to the vendor about a new order."""
    vendor_profile_result = await db.execute(
        select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.vendor_id == vendor.id)
    )
    vendor_wa = vendor_profile_result.scalar_one_or_none()
    if not vendor_wa:
        user_result = await db.execute(select(User).where(User.id == vendor.user_id))
        v_user = user_result.scalar_one_or_none()
        if v_user and v_user.phone:
            clean_phone = v_user.phone.lstrip("+")
            if len(clean_phone) == 10:
                clean_phone = f"91{clean_phone}"
            
            vendor_wa = WhatsAppVendorProfile(
                id=str(uuid.uuid4()) if not is_postgres else uuid.uuid4(),
                vendor_id=vendor.id,
                phone_number=clean_phone,
                display_name=vendor.business_name,
                is_active=True
            )
            db.add(vendor_wa)
            await db.flush()
        else:
            return []

    # Look up the vendor's conversation
    from src.modules.whatsapp.services.state_manager import get_or_create_conversation
    from src.modules.whatsapp.schemas import CanonicalInboundMessage as CM
    from src.modules.whatsapp.services.dispatcher import deliver_outbound_message, queue_outbound_messages

    vendor_conv_result = await db.execute(
        select(WhatsAppConversation).where(
            WhatsAppConversation.phone_number == vendor_wa.phone_number,
            WhatsAppConversation.role == "vendor",
        )
    )
    vendor_conv = vendor_conv_result.scalar_one_or_none()
    if not vendor_conv:
        vendor_conv = WhatsAppConversation(
            phone_number=vendor_wa.phone_number,
            role="vendor",
            vendor_profile_id=vendor_wa.id,
            vendor_id=vendor.id,
            vendor_state="ready_for_orders",
        )
        db.add(vendor_conv)
        await db.flush()

    # Look up customer name
    customer_name = "Unknown"
    if order.customer_id:
        cust_user_result = await db.execute(select(User).where(User.id == order.customer_id))
        cust_user = cust_user_result.scalar_one_or_none()
        if cust_user:
            customer_name = cust_user.name or f"Customer ...{customer_phone[-4:]}"

    # Build and send the notification
    order_text = (
        f"🆕 New order received!\n"
        f"Order ID: {str(order.id)[:8]}\n"
        f"Customer: {customer_name}\n"
        f"Phone: ...{customer_phone[-4:]}\n"
        f"Meal: {order.meal_type.title()}\n"
        f"Total: Rs {order.total_amount}\n"
        f"Address: {order.customer_address or 'N/A'}"
    )
    intent = OutboundMessageIntent(
        text_body=order_text,
        message_type="interactive_button",
        interactive_payload={
            "buttons": [
                {"id": f"vendor_order:accepted:{order.id}", "title": "Accept"},
                {"id": f"vendor_order_prompt:cancelled_by_vendor:{order.id}", "title": "Cancel"},
            ]
        },
    )

    queued_messages = await queue_outbound_messages(db, conversation=vendor_conv, intents=[intent])
    for queued in queued_messages:
        try:
            await deliver_outbound_message(db, conversation=vendor_conv, message=queued)
        except Exception:
            queued.status = "failed"
            await db.flush()

    return []


async def _handle_link_vendor_start(conversation: WhatsAppConversation) -> list[OutboundMessageIntent]:
    conversation.customer_state = "awaiting_vendor_email"
    return [
        OutboundMessageIntent(
            text_body="🔗 *Vendor Account Linking*\n\nTo connect your WhatsApp to your kitchen account, please reply with your registered *Vendor Email Address*."
        )
    ]

async def _handle_vendor_email_input(db: AsyncSession, email: str, conversation: WhatsAppConversation, customer_mapping: WhatsAppCustomerMapping) -> list[OutboundMessageIntent]:
    email = (email or "").strip().lower()
    user_res = await db.execute(select(User).where(User.email == email, User.role == "vendor"))
    user = user_res.scalar_one_or_none()
    
    if not user:
        return [
            OutboundMessageIntent(
                text_body=f"❌ No vendor account found with the email '{email}'.\n\nPlease check the spelling and try again, or type CANCEL to exit."
            )
        ]
        
    vendor_res = await db.execute(select(Vendor).where(Vendor.user_id == user.id))
    vendor = vendor_res.scalar_one_or_none()
    if not vendor:
        return [
            OutboundMessageIntent(
                text_body=f"❌ Your account exists but no kitchen is registered yet. Please create a kitchen on the website first."
            )
        ]
        
    conversation.customer_state = "awaiting_vendor_password"
    conversation.context_payload = {"linking_vendor_email": email}
    
    msg = f"✅ Found vendor account: *{vendor.business_name}*\n\n"
    if user.hashed_password:
        msg += "For security, please enter your account password."
    else:
        msg += "You signed up via Google/Social login. Please reply with SKIP to continue."
        
    return [OutboundMessageIntent(text_body=msg)]

async def _handle_vendor_password_input(db: AsyncSession, password: str, conversation: WhatsAppConversation, customer_mapping: WhatsAppCustomerMapping) -> list[OutboundMessageIntent]:
    password = (password or "").strip()
    email = (conversation.context_payload or {}).get("linking_vendor_email")
    if not email:
        conversation.customer_state = "ready"
        return [OutboundMessageIntent(text_body="Session expired. Please type LINK VENDOR again.")]
        
    user_res = await db.execute(select(User).where(User.email == email, User.role == "vendor"))
    user = user_res.scalar_one_or_none()
    
    if user and user.hashed_password:
        from src.modules.auth.password import verify_password
        if not verify_password(password, user.hashed_password):
            return [OutboundMessageIntent(text_body="❌ Incorrect password. Please try again, or type CANCEL to exit.")]
            
    # Complete the link
    vendor_res = await db.execute(select(Vendor).where(Vendor.user_id == user.id))
    vendor = vendor_res.scalar_one_or_none()
    
    # Check if a WhatsApp profile exists for this vendor
    wa_prof_res = await db.execute(select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.vendor_id == vendor.id))
    wa_prof = wa_prof_res.scalar_one_or_none()
    
    if wa_prof and wa_prof.phone_number != conversation.phone_number:
        return [OutboundMessageIntent(text_body="❌ This kitchen is already linked to a different WhatsApp number. Please contact support.")]
        
    if not wa_prof:
        clean_phone = conversation.phone_number.lstrip("+")
        wa_prof = WhatsAppVendorProfile(
            id=str(uuid.uuid4()) if not is_postgres else uuid.uuid4(),
            vendor_id=vendor.id,
            phone_number=clean_phone,
            display_name=vendor.business_name,
            is_active=True
        )
        db.add(wa_prof)
        await db.flush()
        
    # Promote to vendor
    from src.modules.whatsapp.services.state_manager import promote_conversation_to_vendor
    await promote_conversation_to_vendor(db, conversation=conversation, vendor_profile=wa_prof)
    
    return [
        OutboundMessageIntent(
            text_body=f"✅ *Success!* Your WhatsApp is now linked to *{vendor.business_name}*.\n\n"
                      f"You are now in Vendor Mode. Here's what you can do:\n"
                      f"• ORDERS — View pending orders\n"
                      f"• STATUS — Today's summary\n"
                      f"• BILL — Revenue report\n"
                      f"• UNLINK — Switch back to customer mode\n\n"
                      f"Type 'Hi' to get started!"
        )
    ]

async def handle_customer_message(
    db: AsyncSession,
    *,
    inbound: CanonicalInboundMessage,
    conversation: WhatsAppConversation,
    customer_mapping: WhatsAppCustomerMapping,
) -> list[OutboundMessageIntent]:
    intents: list[OutboundMessageIntent] = []
    action = _interactive_customer_action(inbound)
    text = inbound.text_body or inbound.interactive_title or inbound.interactive_id or ""
    detected_intent = detect_customer_intent(text)
    digits = _selection_digits(inbound, text)
    meal_choice = _meal_choice_from_action(action)

    if action in {"show_menu", "my_bill", "change_vendor"}:
        detected_intent = action

    # Cancel linking flow if requested
    if conversation.customer_state in {"awaiting_vendor_email", "awaiting_vendor_password"}:
        if text.strip().lower() == "cancel":
            conversation.customer_state = "ready"
            conversation.context_payload = {}
            return [OutboundMessageIntent(text_body="Linking cancelled. You are in Customer Mode. Type 'Hi' for menu.")]

    if conversation.customer_state == "awaiting_vendor_email":
        return await _handle_vendor_email_input(db, text, conversation, customer_mapping)
        
    if conversation.customer_state == "awaiting_vendor_password":
        return await _handle_vendor_password_input(db, text, conversation, customer_mapping)
        
    if detected_intent == "link_vendor":
        return await _handle_link_vendor_start(conversation)
    # ── Handle interactive cancel buttons (confirm/abort) regardless of state ──
    if action and action.startswith("confirm_cancel:"):
        order_id = action.split(":", 1)[1]
        return await _execute_customer_cancel(db, inbound=inbound, conversation=conversation, customer_mapping=customer_mapping, order_id=order_id)

    if action == "cancel_no":
        conversation.customer_state = "ready"
        return [OutboundMessageIntent(text_body="Cancellation aborted. Your order is still active. ✅")]

    if detected_intent == "help":
        selected_vendor_name = (conversation.context_payload or {}).get("selected_vendor_name", "")
        return [_build_customer_help_intent(selected_vendor_name)]

    # ====================================================================
    # ONBOARDING FLOW (not yet completed)
    # ====================================================================
    if not customer_mapping.onboarding_completed:

        # --- Step: Awaiting address (WhatsApp-only auto-registration) ---
        if conversation.customer_state == "awaiting_address":
            address_text = (inbound.text_body or "").strip()
            if len(address_text) >= 5:
                # Save the address
                user, profile = await _ensure_user_and_profile(
                    db, customer_mapping=customer_mapping, phone_number=inbound.from_phone,
                )
                profile.current_address = address_text
                profile.default_vendor_id = customer_mapping.default_vendor_id
                conversation.user_id = user.id

                customer_mapping.onboarding_completed = True
                customer_mapping.opt_in_status = "opted_in"
                conversation.customer_state = "ready"

                vendor_name = (conversation.context_payload or {}).get("selected_vendor_name", "your vendor")
                intents.append(_customer_home_buttons(vendor_name))
                return intents
            else:
                intents.append(
                    OutboundMessageIntent(
                        text_body="That address seems too short. Please send your full delivery address (e.g., 'Tower B, Apt 4, Near Mall, Pune 411001')."
                    )
                )
                return intents

        # --- Step: User sent a 6-digit pincode ---
        if len(digits) == 6:
            vendors = await _discover_vendors_for_pincode(db, digits)
            customer_mapping.current_pincode = digits
            conversation.customer_state = "awaiting_vendor_selection"
            conversation.context_payload = {
                "vendor_options": [
                    {"index": idx, "vendor_id": str(vendor.id), "business_name": vendor.business_name}
                    for idx, vendor in enumerate(vendors[:9], start=1)
                ]
            }
            if not vendors:
                intents.append(
                    OutboundMessageIntent(
                        text_body=f"We could not find active kitchens for pincode {digits} yet. Please try a nearby pincode or contact support."
                    )
                )
                return intents

            vendor_lines = [
                f"{option['index']}. {option['business_name']}"
                for option in conversation.context_payload["vendor_options"]
            ]
            intents.append(
                _vendor_list_intent(
                    text_body=(
                        f"Thanks. We found these kitchens for pincode {digits}:\n"
                        + "\n".join(vendor_lines)
                        + "\nReply with the number or tap a kitchen below."
                    ),
                    vendors=conversation.context_payload["vendor_options"],
                    button_text="Choose kitchen",
                )
            )
            return intents

        # --- Step: User selected a vendor ---
        if conversation.customer_state == "awaiting_vendor_selection" and digits and conversation.context_payload:
            vendor_options = conversation.context_payload.get("vendor_options") or []
            selected = next((option for option in vendor_options if str(option["index"]) == digits), None)
            if selected:
                db_vendor_id = _coerce_vendor_id(selected["vendor_id"])
                customer_mapping.default_vendor_id = db_vendor_id
                conversation.vendor_id = db_vendor_id
                conversation.context_payload = {
                    "selected_vendor_id": selected["vendor_id"],
                    "selected_vendor_name": selected["business_name"],
                }

                # Auto-create user and ask for address
                user, profile = await _ensure_user_and_profile(
                    db, customer_mapping=customer_mapping, phone_number=inbound.from_phone,
                )
                conversation.user_id = user.id

                if profile.current_address and profile.current_address != "Address not set":
                    # Already has address (e.g., web-registered user)
                    customer_mapping.onboarding_completed = True
                    customer_mapping.opt_in_status = "opted_in"
                    conversation.customer_state = "ready"
                    intents.append(_customer_home_buttons(selected["business_name"]))
                else:
                    # Ask for delivery address
                    conversation.customer_state = "awaiting_address"
                    intents.append(
                        OutboundMessageIntent(
                            text_body=(
                                f"Great choice! {selected['business_name']} is set as your vendor.\n\n"
                                "Now, please send your full delivery address so we know where to deliver."
                            )
                        )
                    )
                return intents

            intents.append(
                OutboundMessageIntent(
                    text_body="Please reply with one of the listed vendor numbers so I can set your default vendor."
                )
            )
            return intents

        # --- Default: Ask for pincode ---
        conversation.customer_state = "awaiting_pincode"
        intents.append(
            OutboundMessageIntent(
                text_body="Welcome to TheLSC on WhatsApp. Please send your 6-digit delivery pincode to find available kitchens."
            )
        )
        return intents

    # ====================================================================
    # POST-ONBOARDING FLOWS
    # ====================================================================

    # --- Handle address collection (redirected from order confirmation) ---
    if conversation.customer_state == "awaiting_address":
        # Allow known commands to pass through even during address collection
        if detected_intent not in {"help", "show_menu", "my_bill", "order_status", "change_vendor", "greeting"}:
            address_text = (inbound.text_body or "").strip()
            if len(address_text) >= 5:
                user, profile = await _ensure_user_and_profile(
                    db, customer_mapping=customer_mapping, phone_number=inbound.from_phone,
                )
                profile.current_address = address_text
                conversation.customer_state = "ready"

                # If there was a pending order context, tell them to re-select
                intents.append(
                    OutboundMessageIntent(
                        text_body=f"Address saved: {address_text}\n\nPlease select your item from the menu again to place your order."
                    )
                )
                return intents
            else:
                intents.append(
                    OutboundMessageIntent(
                        text_body="That address seems too short. Please send your full delivery address (e.g., 'Tower B, Apt 4, Near Mall, Pune 411001')."
                    )
                )
                return intents

    if detected_intent == "help":
        vendor_name = (conversation.context_payload or {}).get("selected_vendor_name", "")
        vendor_line = f"Current vendor: {vendor_name}\n\n" if vendor_name else ""
        intents.append(
            OutboundMessageIntent(
                text_body=(
                    f"📖 *Help — Available Commands*\n\n"
                    f"{vendor_line}"
                    f"• *MENU* — Browse today's menu & place orders\n"
                    f"• *BILL* — View your bill summary (today + all-time)\n"
                    f"• *STATUS* — Check your latest order status\n"
                    f"• *CANCEL* — Cancel your latest pending order\n"
                    f"• *CHANGE VENDOR* — Switch to a different kitchen\n"
                    f"• *HELP* — Show this help message\n\n"
                    f"💡 *How to order:*\n"
                    f"1️⃣ Type *MENU* to see available items\n"
                    f"2️⃣ Tap on an item to select it\n"
                    f"3️⃣ Choose Lunch or Dinner slot\n"
                    f"4️⃣ Your order is placed! ✅\n\n"
                    f"Need support? Contact us at support@thelsc.in"
                )
            )
        )
        return intents

    if detected_intent == "greeting":
        vendor_name = (conversation.context_payload or {}).get("selected_vendor_name", "your vendor")
        conversation.customer_state = "ready"
        intents.append(
            OutboundMessageIntent(
                text_body=f"Welcome back! 👋 You're connected to {vendor_name}. What would you like to do?",
                message_type="interactive_button",
                interactive_payload={
                    "buttons": [
                        {"id": "show_menu", "title": "Show Menu"},
                        {"id": "my_bill", "title": "My Bill"},
                        {"id": "change_vendor", "title": "Change Vendor"},
                    ]
                },
            )
        )
        return intents

    if detected_intent == "show_menu":
        vendor_id = customer_mapping.default_vendor_id or conversation.vendor_id
        if not vendor_id:
            customer_mapping.onboarding_completed = False
            conversation.customer_state = "awaiting_pincode"
            intents.append(
                OutboundMessageIntent(
                    text_body="I need your delivery pincode again before I can show the menu. Please send your 6-digit pincode."
                )
            )
            return intents

        menu_lines = await _today_menu_lines(db, str(vendor_id))
        menu_options = await _today_menu_options(db, str(vendor_id))
        conversation.customer_state = "browsing_menu"
        conversation.context_payload = {
            "menu_options": menu_options,
            "selected_vendor_id": str(vendor_id),
        }
        if not menu_lines:
            intents.append(
                OutboundMessageIntent(
                    text_body="Today's menu is not available yet. Please try again a little later."
                )
            )
        else:
            intents.append(
                _menu_list_intent(
                    text_body="Today's available menu:\n" + "\n".join(menu_lines) + "\nReply with the item number/name or tap an item below.",
                    items=menu_options,
                )
            )
        return intents

    if detected_intent == "my_bill":
        from src.shared.timezone import get_ist_now as _get_ist_now
        from sqlalchemy.orm import selectinload

        today = _get_ist_now().date()

        # ── Today's delivered orders (with vendor info) ──
        today_orders_result = await db.execute(
            select(Order)
            .where(
                Order.customer_id == customer_mapping.user_id,
                Order.status == "delivered",
                func.date(Order.order_date) == today,
            )
            .options(selectinload(Order.vendor))
            .order_by(Order.order_date.asc())
        )
        today_orders = today_orders_result.scalars().all()
        today_total = sum(order.total_amount or Decimal("0") for order in today_orders)

        # Per-vendor breakdown for today
        today_vendor_totals: dict[str, dict] = {}
        for order in today_orders:
            vid = str(order.vendor_id)
            if vid not in today_vendor_totals:
                vendor_name = order.vendor.business_name if order.vendor else "Unknown"
                today_vendor_totals[vid] = {"name": vendor_name, "total": Decimal("0"), "count": 0}
            today_vendor_totals[vid]["total"] += order.total_amount or Decimal("0")
            today_vendor_totals[vid]["count"] += 1

        if today_vendor_totals:
            today_lines = [
                f"  {data['name']}: {data['count']} order(s) — Rs {data['total']}"
                for data in today_vendor_totals.values()
            ]
            today_section = "\n".join(today_lines)
        else:
            today_section = "  No delivered orders today."

        # ── All-time delivered orders (per-vendor breakdown) ──
        all_orders_result = await db.execute(
            select(Order)
            .where(
                Order.customer_id == customer_mapping.user_id,
                Order.status == "delivered",
            )
            .options(selectinload(Order.vendor))
        )
        all_orders = all_orders_result.scalars().all()
        all_time_total = sum(order.total_amount or Decimal("0") for order in all_orders)
        all_time_count = len(all_orders)

        all_vendor_totals: dict[str, dict] = {}
        for order in all_orders:
            vid = str(order.vendor_id)
            if vid not in all_vendor_totals:
                vendor_name = order.vendor.business_name if order.vendor else "Unknown"
                all_vendor_totals[vid] = {"name": vendor_name, "total": Decimal("0"), "count": 0}
            all_vendor_totals[vid]["total"] += order.total_amount or Decimal("0")
            all_vendor_totals[vid]["count"] += 1

        if all_vendor_totals:
            all_time_lines = [
                f"  {data['name']}: {data['count']} order(s) — Rs {data['total']}"
                for data in all_vendor_totals.values()
            ]
            all_time_section = "\n".join(all_time_lines)
        else:
            all_time_section = "  No orders yet."

        conversation.customer_state = "ready"
        intents.append(
            OutboundMessageIntent(
                text_body=(
                    f"📊 Your bill summary:\n\n"
                    f"Today's orders:\n{today_section}\n"
                    f"Today's total: Rs {today_total}\n\n"
                    f"All time ({all_time_count} orders):\n{all_time_section}\n"
                    f"Running total: Rs {all_time_total}"
                )
            )
        )
        return intents

    if detected_intent == "order_status":
        if not customer_mapping.user_id:
            intents.append(OutboundMessageIntent(text_body="No orders found."))
            return intents

        latest_order_result = await db.execute(
            select(Order).where(
                Order.customer_id == customer_mapping.user_id,
            ).options(_selectinload(Order.vendor)).order_by(Order.order_date.desc()).limit(1)
        )
        latest_order = latest_order_result.scalar_one_or_none()
        if latest_order:
            vendor_name = latest_order.vendor.business_name if latest_order.vendor else "Unknown"
            status_text = (
                f"Latest order ({str(latest_order.id)[:8]}):\n"
                f"Vendor: {vendor_name}\n"
                f"Status: {latest_order.status.replace('_', ' ').title()}\n"
                f"Meal: {latest_order.meal_type.title()}\n"
                f"Total: Rs {latest_order.total_amount}"
            )

            # Show cancel button if order is still cancellable
            if latest_order.status == "pending":
                intents.append(
                    OutboundMessageIntent(
                        text_body=status_text,
                        message_type="interactive_button",
                        interactive_payload={
                            "buttons": [
                                {"id": f"confirm_cancel:{latest_order.id}", "title": "Cancel Order"},
                                {"id": "show_menu", "title": "New Order"},
                            ]
                        },
                    )
                )
            else:
                intents.append(OutboundMessageIntent(text_body=status_text))
        else:
            intents.append(OutboundMessageIntent(text_body="No orders found yet. Try ordering from the menu!"))
        return intents

    if detected_intent == "cancel_order":
        return await _handle_cancel_order_intent(db, conversation=conversation, customer_mapping=customer_mapping)

    if detected_intent == "change_vendor":
        pincode = customer_mapping.current_pincode
        if not pincode:
            customer_mapping.onboarding_completed = False
            conversation.customer_state = "awaiting_pincode"
            intents.append(
                OutboundMessageIntent(
                    text_body="Please send your 6-digit pincode so I can show alternate vendors."
                )
            )
            return intents

        vendors = await _discover_vendors_for_pincode(db, pincode)
        current_vendor_id = str(customer_mapping.default_vendor_id) if customer_mapping.default_vendor_id else None
        filtered = [vendor for vendor in vendors if str(vendor.id) != current_vendor_id]
        conversation.customer_state = "switching_vendor"
        conversation.context_payload = {
            "vendor_options": [
                {"index": idx, "vendor_id": str(vendor.id), "business_name": vendor.business_name}
                for idx, vendor in enumerate(filtered[:9], start=1)
            ]
        }
        if not filtered:
            intents.append(
                OutboundMessageIntent(
                    text_body="No alternate vendors are active for your current pincode right now."
                )
            )
            conversation.customer_state = "ready"
            return intents
        else:
            lines = [f"{option['index']}. {option['business_name']}" for option in conversation.context_payload["vendor_options"]]
            intents.append(
                _vendor_list_intent(
                    text_body="Here are alternate vendors for your pincode:\n" + "\n".join(lines) + "\nReply with the vendor number or tap a kitchen below.",
                    vendors=conversation.context_payload["vendor_options"],
                    button_text="Switch vendor",
                )
            )
            return intents

    # --- Switching vendor selection ---
    if conversation.customer_state == "switching_vendor" and digits and conversation.context_payload:
        vendor_options = conversation.context_payload.get("vendor_options") or []
        selected = next((option for option in vendor_options if str(option["index"]) == digits), None)
        if selected:
            db_vendor_id = _coerce_vendor_id(selected["vendor_id"])
            customer_mapping.default_vendor_id = db_vendor_id
            conversation.vendor_id = db_vendor_id
            conversation.customer_state = "ready"
            conversation.context_payload = {
                "selected_vendor_id": selected["vendor_id"],
                "selected_vendor_name": selected["business_name"],
            }
            if customer_mapping.user_id:
                profile_result = await db.execute(
                    select(CustomerProfile).where(CustomerProfile.user_id == customer_mapping.user_id)
                )
                profile = profile_result.scalar_one_or_none()
                if profile:
                    profile.default_vendor_id = db_vendor_id
            intents.append(
                _customer_home_buttons(selected["business_name"])
            )
        return intents

    # --- Menu browsing ---
    if conversation.customer_state == "browsing_menu" and conversation.context_payload:
        menu_options = conversation.context_payload.get("menu_options") or []
        selected = None
        if digits:
            selected = next((option for option in menu_options if str(option["index"]) == digits), None)
        if not selected and text:
            normalized_text = text.strip().lower()
            selected = next(
                (option for option in menu_options if option["item_name"].strip().lower() == normalized_text),
                None,
            )
        if selected:
            # Check availability before showing meal slot buttons
            today = get_ist_now().date()
            vendor_id_for_slots = (
                conversation.context_payload.get("selected_vendor_id")
                or str(customer_mapping.default_vendor_id or "")
            )
            lunch_ok, dinner_ok = True, True
            if vendor_id_for_slots:
                slot_vendor_result = await db.execute(
                    select(Vendor).where(Vendor.id == _coerce_vendor_id(vendor_id_for_slots))
                )
                slot_vendor = slot_vendor_result.scalar_one_or_none()
                if slot_vendor:
                    slots = await _get_available_meal_slots(db, vendor=slot_vendor, today=today)
                    lunch_ok, dinner_ok = slots["lunch"], slots["dinner"]

            if not lunch_ok and not dinner_ok:
                intents.append(
                    OutboundMessageIntent(
                        text_body=(
                            "Sorry! Both lunch and dinner orders are closed for today. "
                            "Please try again tomorrow, or type MENU tomorrow morning."
                        )
                    )
                )
                return intents

            conversation.customer_state = "confirming_order"
            conversation.context_payload = {
                "selected_vendor_id": conversation.context_payload.get("selected_vendor_id"),
                "selected_menu_item_id": selected["menu_item_id"],
                "selected_item_name": selected["item_name"],
                "selected_item_price": selected["price"],
            }
            intents.append(_meal_choice_intent(
                selected["item_name"], selected["price"],
                lunch_ok=lunch_ok, dinner_ok=dinner_ok,
            ))
            return intents

    # --- Order confirmation (meal choice selected) ---
    if conversation.customer_state == "confirming_order" and meal_choice:
        # Ensure user and profile exist
        user, profile = await _ensure_user_and_profile(
            db, customer_mapping=customer_mapping, phone_number=inbound.from_phone,
        )

        if not profile.current_address or profile.current_address == "Address not set":
            intents.append(
                OutboundMessageIntent(
                    text_body="I need your delivery address first. Please send your full delivery address."
                )
            )
            conversation.customer_state = "awaiting_address"
            return intents

        context = conversation.context_payload or {}
        selected_vendor_id = context.get("selected_vendor_id") or customer_mapping.default_vendor_id or conversation.vendor_id
        selected_menu_item_id = context.get("selected_menu_item_id")
        if not selected_vendor_id or not selected_menu_item_id:
            conversation.customer_state = "ready"
            intents.append(
                OutboundMessageIntent(
                    text_body="I lost the selected menu item context. Please open the menu again."
                )
            )
            return intents

        vendor_result = await db.execute(select(Vendor).where(Vendor.id == _coerce_vendor_id(str(selected_vendor_id))))
        vendor = vendor_result.scalar_one_or_none()
        if vendor is None:
            intents.append(
                OutboundMessageIntent(
                    text_body="Your selected vendor is not available right now. Please choose a vendor again."
                )
            )
            return intents

        # Final cutoff gate — last line of defence before placing the order
        today = get_ist_now().date()
        slots = await _get_available_meal_slots(db, vendor=vendor, today=today)
        if not slots.get(meal_choice, False):
            cutoff_str = vendor.lunch_cutoff_time if meal_choice == "lunch" else vendor.dinner_cutoff_time
            intents.append(
                OutboundMessageIntent(
                    text_body=(
                        f"Sorry, {meal_choice.title()} orders are now closed"
                        + (f" (cutoff was {cutoff_str} IST)" if cutoff_str else "")
                        + ". Please try again tomorrow or choose the other meal slot."
                    )
                )
            )
            conversation.customer_state = "ready"
            return intents

        from src.modules.customer.services.order_service import create_customer_order

        try:
            order, vendor = await create_customer_order(
                db,
                user=user,
                profile=profile,
                order_data=OrderCreate(
                    vendor_id=UUID(str(selected_vendor_id)),
                    meal_type=meal_choice,
                    items=[OrderItemCreate(menu_item_id=UUID(str(selected_menu_item_id)), quantity=1)],
                ),
                background_tasks=None,
            )
        except Exception as exc:
            intents.append(
                OutboundMessageIntent(text_body=f"Could not place order: {str(exc)}")
            )
            return intents

        conversation.active_order_id = order.id
        conversation.customer_state = "ready"
        conversation.context_payload = {
            "selected_vendor_id": str(vendor.id),
            "selected_vendor_name": vendor.business_name,
            "last_order_id": str(order.id),
        }
        intents.append(
            OutboundMessageIntent(
                text_body=(
                    f"Order placed successfully with {vendor.business_name}.\n"
                    f"Meal: {meal_choice.title()}\n"
                    f"Status: {order.status}\n"
                    f"Total: Rs {order.total_amount}"
                ),
                message_type="interactive_button",
                interactive_payload={
                    "buttons": [
                        {"id": f"confirm_cancel:{order.id}", "title": "Cancel Order"},
                        {"id": "show_menu", "title": "Order More"},
                    ]
                },
            )
        )

        # Notify vendor via WhatsApp
        await _notify_vendor_new_order(
            db,
            order=order,
            vendor=vendor,
            customer_phone=inbound.from_phone,
        )

        return intents

    # --- Fallback ---
    intents.append(
        OutboundMessageIntent(
            text_body="I didn't understand that. Type *HELP* for a list of commands, or try:\n• MENU — browse items\n• BILL — your bill\n• STATUS — order status\n• CANCEL — cancel your order"
        )
    )
    return intents


# ====================================================================
# CUSTOMER CANCELLATION FLOW
# ====================================================================


async def _handle_cancel_order_intent(
    db: AsyncSession,
    *,
    conversation: WhatsAppConversation,
    customer_mapping: WhatsAppCustomerMapping,
) -> list[OutboundMessageIntent]:
    """Show the customer's latest cancellable order(s) with a confirm/abort button."""
    if not customer_mapping.user_id:
        return [OutboundMessageIntent(text_body="You don't have any orders to cancel.")]

    today = get_ist_now().date()
    cancellable_result = await db.execute(
        select(Order)
        .where(
            Order.customer_id == customer_mapping.user_id,
            Order.status == "pending",
            func.date(Order.order_date) == today,
        )
        .options(_selectinload(Order.vendor))
        .order_by(Order.order_date.desc())
        .limit(3)
    )
    cancellable_orders = cancellable_result.scalars().all()

    if not cancellable_orders:
        # Check if there are non-cancellable recent orders
        recent_result = await db.execute(
            select(Order)
            .where(Order.customer_id == customer_mapping.user_id)
            .options(_selectinload(Order.vendor))
            .order_by(Order.order_date.desc())
            .limit(1)
        )
        recent = recent_result.scalar_one_or_none()
        if recent and recent.status in ("accepted", "preparing", "dispatched"):
            return [
                OutboundMessageIntent(
                    text_body=(
                        f"Your latest order ({str(recent.id)[:8]}) is already *{recent.status.replace('_', ' ')}* "
                        f"and cannot be cancelled.\n\n"
                        f"Please contact your vendor directly if you need to cancel."
                    )
                )
            ]
        return [OutboundMessageIntent(text_body="You don't have any pending orders to cancel right now.")]

    if len(cancellable_orders) == 1:
        order = cancellable_orders[0]
        vendor_name = order.vendor.business_name if order.vendor else "Unknown"
        return [
            OutboundMessageIntent(
                text_body=(
                    f"❓ Cancel this order?\n\n"
                    f"Order: {str(order.id)[:8]}\n"
                    f"Vendor: {vendor_name}\n"
                    f"Meal: {order.meal_type.title()}\n"
                    f"Total: Rs {order.total_amount}"
                ),
                message_type="interactive_button",
                interactive_payload={
                    "buttons": [
                        {"id": f"confirm_cancel:{order.id}", "title": "Yes, Cancel"},
                        {"id": "cancel_no", "title": "No, Keep It"},
                    ]
                },
            )
        ]

    # Multiple cancellable orders — show as list
    rows = []
    for order in cancellable_orders:
        vendor_name = order.vendor.business_name if order.vendor else "Unknown"
        rows.append({
            "id": f"confirm_cancel:{order.id}",
            "title": f"{vendor_name} - {order.meal_type.title()}"[:24],
            "description": f"Rs {order.total_amount} | #{str(order.id)[:8]}",
        })

    return [
        OutboundMessageIntent(
            text_body=f"You have {len(cancellable_orders)} pending orders today. Which one do you want to cancel?",
            message_type="interactive_list",
            interactive_payload={
                "button_text": "Choose order",
                "sections": [
                    {
                        "title": "Pending orders",
                        "rows": rows,
                    }
                ],
            },
        )
    ]


async def _execute_customer_cancel(
    db: AsyncSession,
    *,
    inbound: CanonicalInboundMessage,
    conversation: WhatsAppConversation,
    customer_mapping: WhatsAppCustomerMapping,
    order_id: str,
) -> list[OutboundMessageIntent]:
    """Execute the cancellation after customer confirms."""
    if not customer_mapping.user_id:
        return [OutboundMessageIntent(text_body="Could not find your account. Please try again.")]

    result = await db.execute(
        select(Order)
        .where(
            Order.id == order_id,
            Order.customer_id == customer_mapping.user_id,
        )
        .options(
            _selectinload(Order.vendor),
            _selectinload(Order.items).selectinload(OrderItem.menu_item),
        )
    )
    order = result.scalar_one_or_none()

    if not order:
        return [OutboundMessageIntent(text_body="Order not found. It may have already been processed.")]

    if order.status in ("cancelled", "cancelled_by_customer", "cancelled_by_vendor", "rejected", "failed_delivery"):
        return [OutboundMessageIntent(text_body=f"Order {str(order.id)[:8]} is already cancelled.")]

    if order.status in ("delivered",):
        return [OutboundMessageIntent(text_body="Cannot cancel a delivered order.")]

    if order.status in ("accepted", "preparing", "dispatched"):
        return [
            OutboundMessageIntent(
                text_body=(
                    f"Order {str(order.id)[:8]} is already *{order.status.replace('_', ' ')}* "
                    f"and cannot be cancelled via WhatsApp.\n\n"
                    f"Please contact the vendor directly."
                )
            )
        ]

    # Check cutoff time (mirror website logic)
    vendor = order.vendor
    if vendor:
        cutoff_str = vendor.lunch_cutoff_time if order.meal_type == "lunch" else vendor.dinner_cutoff_time
        if cutoff_str:
            try:
                h, m = map(int, cutoff_str.split(":"))
                now = get_ist_now()
                from datetime import time as dt_time
                cutoff = dt_time(h, m)
                if now.time() >= cutoff:
                    return [
                        OutboundMessageIntent(
                            text_body=(
                                f"Cannot cancel order after {cutoff_str} IST.\n"
                                f"The cutoff time has passed. Please contact the vendor directly."
                            )
                        )
                    ]
            except (ValueError, AttributeError):
                pass

    # Execute cancellation
    order.status = "cancelled_by_customer"
    order.cancelled_by = customer_mapping.user_id
    order.cancelled_at = get_ist_now()
    order.cancellation_reason = "Cancelled by customer via WhatsApp"
    await db.flush()

    conversation.customer_state = "ready"
    conversation.active_order_id = None

    vendor_name = vendor.business_name if vendor else "Unknown"
    intents = [
        OutboundMessageIntent(
            text_body=(
                f"✅ Order {str(order.id)[:8]} has been cancelled.\n\n"
                f"Vendor: {vendor_name}\n"
                f"Meal: {order.meal_type.title()}\n"
                f"Amount: Rs {order.total_amount}\n\n"
                f"Type MENU to place a new order."
            )
        )
    ]

    # Notify vendor via WhatsApp
    await _notify_vendor_customer_cancelled(
        db,
        order=order,
        vendor=vendor,
        customer_phone=inbound.from_phone,
    )

    return intents


async def _notify_vendor_customer_cancelled(
    db: AsyncSession,
    *,
    order: Order,
    vendor,
    customer_phone: str,
) -> None:
    """Notify the vendor via WhatsApp that a customer cancelled their order."""
    from src.modules.whatsapp.services.dispatcher import deliver_outbound_message, queue_outbound_messages

    vendor_profile_result = await db.execute(
        select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.vendor_id == vendor.id)
    )
    vendor_wa = vendor_profile_result.scalar_one_or_none()
    if not vendor_wa:
        return

    vendor_conv_result = await db.execute(
        select(WhatsAppConversation).where(
            WhatsAppConversation.phone_number == vendor_wa.phone_number,
            WhatsAppConversation.role == "vendor",
        )
    )
    vendor_conv = vendor_conv_result.scalar_one_or_none()
    if not vendor_conv:
        return

    # Look up customer name
    customer_name = "Unknown"
    if order.customer_id:
        from src.shared.models import User
        cust_user_result = await db.execute(select(User).where(User.id == order.customer_id))
        cust_user = cust_user_result.scalar_one_or_none()
        if cust_user:
            customer_name = cust_user.name or f"Customer ...{customer_phone[-4:]}"

    cancel_text = (
        f"❌ Order cancelled by customer\n"
        f"Order ID: {str(order.id)[:8]}\n"
        f"Customer: {customer_name}\n"
        f"Meal: {order.meal_type.title()}\n"
        f"Total: Rs {order.total_amount}\n"
        f"Reason: {order.cancellation_reason or 'No reason given'}"
    )
    intent = OutboundMessageIntent(text_body=cancel_text)

    queued_messages = await queue_outbound_messages(db, conversation=vendor_conv, intents=[intent])
    for queued in queued_messages:
        try:
            await deliver_outbound_message(db, conversation=vendor_conv, message=queued)
        except Exception:
            queued.status = "failed"
            await db.flush()
