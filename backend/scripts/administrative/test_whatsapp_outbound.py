"""
Send a direct WhatsApp text via Meta Cloud API using backend env configuration.

Usage:
    python scripts/administrative/test_whatsapp_outbound.py 9198XXXXXXXX "Hello from TheLSC"
"""

import asyncio
import sys
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[2]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from src.modules.whatsapp.services.gateway import send_meta_text_message


async def main() -> None:
    if len(sys.argv) < 3:
        print("Usage: python scripts/administrative/test_whatsapp_outbound.py <phone> <message>")
        raise SystemExit(1)

    phone = sys.argv[1]
    message = " ".join(sys.argv[2:])
    response = await send_meta_text_message(to_phone=phone, text_body=message)
    print(response)


if __name__ == "__main__":
    asyncio.run(main())
