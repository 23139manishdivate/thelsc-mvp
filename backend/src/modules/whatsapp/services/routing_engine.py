from typing import Optional


def _normalized_text(text: Optional[str]) -> str:
    return (text or "").strip().lower()


def detect_customer_intent(text: Optional[str]) -> str:
    normalized = _normalized_text(text)
    if not normalized:
        return "unknown"
    if normalized in {"hi", "hello", "start", "hey"}:
        return "greeting"
    if normalized in {"help"}:
        return "help"
    if normalized in {"link vendor", "login vendor", "connect vendor", "vendor login"}:
        return "link_vendor"
    if normalized in {"show menu", "menu"}:
        return "show_menu"
    if normalized in {"my bill", "bill"}:
        return "my_bill"
    if normalized in {"change vendor", "switch vendor"}:
        return "change_vendor"
    if normalized in {"order status", "status", "my order"}:
        return "order_status"
    if normalized in {"cancel", "cancel order", "cancel my order"}:
        return "cancel_order"
    if normalized.isdigit() and len(normalized) in {1, 6}:
        return "numeric_input"
    return "unknown"


def detect_vendor_intent(text: Optional[str]) -> str:
    normalized = _normalized_text(text)
    if not normalized:
        return "unknown"
    if normalized in {"hi", "hello", "hey", "start"}:
        return "greeting"
    if normalized in {"help"}:
        return "help"
    if normalized in {"ready"}:
        return "ready"
    if normalized in {"status"}:
        return "status"
    if normalized in {"orders", "pending", "pending orders", "show orders"}:
        return "orders"
    if normalized in {"unlink", "disconnect", "logout"}:
        return "unlink"
    if normalized in {"bill", "my bill"}:
        return "bill"
    if normalized in {"pause", "pause orders", "pause today"}:
        return "pause"
    if normalized in {"resume", "resume today"}:
        return "resume"
    if normalized in {"dispatch", "dispatch all"}:
        return "dispatch"
    if normalized in {"deliver all", "deliver", "mark delivered"}:
        return "deliver_all"
    if normalized in {"accept all", "accept all orders"}:
        return "accept_all"
    if normalized.startswith("cancel ") or normalized in {"cancel"}:
        return "cancel_order"
    return "unknown"
