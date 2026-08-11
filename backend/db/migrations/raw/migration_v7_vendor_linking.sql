-- Migration V7: Add vendor linking states to WhatsApp conversation states
ALTER TABLE wa_conversations DROP CONSTRAINT IF EXISTS wa_customer_state;
ALTER TABLE wa_conversations ADD CONSTRAINT wa_customer_state CHECK (
    customer_state IS NULL OR customer_state IN (
        'unknown', 'awaiting_pincode', 'awaiting_vendor_selection',
        'awaiting_address', 'awaiting_vendor_email', 'awaiting_vendor_password',
        'ready', 'browsing_menu', 'confirming_order',
        'pending_payment', 'switching_vendor'
    )
);
