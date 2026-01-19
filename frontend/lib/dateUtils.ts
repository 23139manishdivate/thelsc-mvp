/**
 * Get current date in IST (Indian Standard Time) timezone
 * Returns date string in YYYY-MM-DD format
 */
export function getISTDateString(): string {
    // IST is UTC+5:30
    const now = new Date();
    // Get UTC time in milliseconds
    const utcTime = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
    // Add IST offset (5 hours 30 minutes)
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istTime = new Date(utcTime + istOffset);

    // Format as YYYY-MM-DD
    const year = istTime.getFullYear();
    const month = String(istTime.getMonth() + 1).padStart(2, '0');
    const day = String(istTime.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Get IST date for a given offset in days
 * @param daysOffset - Number of days to offset (negative for past, positive for future)
 * @returns Date string in YYYY-MM-DD format
 */
export function getISTDateWithOffset(daysOffset: number): string {
    const now = new Date();
    // Get UTC time in milliseconds
    const utcTime = now.getTime() + (now.getTimezoneOffset() * 60 * 1000);
    // Add IST offset (5 hours 30 minutes) and day offset
    const istOffset = 5.5 * 60 * 60 * 1000;
    const dayOffset = daysOffset * 24 * 60 * 60 * 1000;
    const istTime = new Date(utcTime + istOffset + dayOffset);

    // Format as YYYY-MM-DD
    const year = istTime.getFullYear();
    const month = String(istTime.getMonth() + 1).padStart(2, '0');
    const day = String(istTime.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Convert any date/datetime string from the backend to IST date string (YYYY-MM-DD)
 * 
 * IMPORTANT: The backend stores datetime values in IST timezone (naive, without timezone info).
 * This means when we receive "2026-01-18T13:24:00", it IS already 1:24 PM IST.
 * We should NOT add another +5:30 offset - that would cause double conversion.
 * 
 * @param dateStr - Datetime string from backend (already in IST, just without 'Z' suffix)
 * @returns Date string in YYYY-MM-DD format in IST
 */
export function toISTDateString(dateStr: string): string {
    // The datetime from backend is already in IST (stored as naive datetime in IST)
    // Parse it directly without timezone conversion
    const date = new Date(dateStr);

    // Extract year, month, day directly from the parsed date
    // Note: JavaScript Date parses naive datetime strings as local time
    // which might cause issues if browser is not in IST timezone
    // So we extract the date parts from the original string if possible

    // Try to extract from ISO format first (YYYY-MM-DDTHH:MM:SS)
    const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }

    // Fallback to Date parsing (less reliable for cross-timezone)
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Convert any date/datetime string from the backend to IST time string (h:mm AM/PM format)
 * 
 * IMPORTANT: The backend stores datetime values in IST timezone (naive, without timezone info).
 * This means when we receive "2026-01-18T13:24:00", it IS already 1:24 PM IST.
 * We should NOT add another +5:30 offset - that would cause double conversion.
 * 
 * @param dateStr - Datetime string from backend (already in IST, just without 'Z' suffix)
 * @returns Time string in h:mm AM/PM format in IST
 */
export function toISTTimeString(dateStr: string): string {
    // Try to extract time from ISO format first (YYYY-MM-DDTHH:MM:SS)
    // This is the most reliable way to avoid timezone issues
    const isoMatch = dateStr.match(/T(\d{2}):(\d{2})/);
    if (isoMatch) {
        let hours = parseInt(isoMatch[1], 10);
        const minutes = isoMatch[2];
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12; // Convert to 12-hour format
        return `${hours}:${minutes} ${ampm}`;
    }

    // Fallback: The datetime from backend is already in IST
    // Parse it and extract time without any conversion
    const date = new Date(dateStr);

    // Extract hours and minutes
    // Note: This will use local timezone which may not be IST
    // If user is not in IST, this will be wrong - but the ISO parsing above should catch most cases
    let hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12; // Convert to 12-hour format

    return `${hours}:${minutes} ${ampm}`;
}
