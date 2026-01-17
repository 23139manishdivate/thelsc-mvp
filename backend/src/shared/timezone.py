"""
Timezone Utilities

Common timezone utilities shared across the application.
"""

from datetime import datetime, timezone, timedelta

# Indian Standard Time is UTC+5:30
IST = timezone(timedelta(hours=5, minutes=30))


def get_ist_now():
    """Get current datetime in IST timezone (naive)."""
    return datetime.now(IST).replace(tzinfo=None)


def utc_to_ist(utc_dt):
    """Convert UTC datetime to IST."""
    if utc_dt.tzinfo is None:
        utc_dt = utc_dt.replace(tzinfo=timezone.utc)
    return utc_dt.astimezone(IST)


def ist_to_utc(ist_dt):
    """Convert IST datetime to UTC."""
    if ist_dt.tzinfo is None:
        ist_dt = ist_dt.replace(tzinfo=IST)
    return ist_dt.astimezone(timezone.utc)
