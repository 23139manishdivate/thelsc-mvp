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
 * Convert any date/datetime string to IST date string (YYYY-MM-DD)
 * @param dateStr - ISO date string or datetime string
 * @returns Date string in YYYY-MM-DD format in IST
 */
export function toISTDateString(dateStr: string): string {
    const date = new Date(dateStr);
    // Get UTC time in milliseconds
    const utcTime = date.getTime() + (date.getTimezoneOffset() * 60 * 1000);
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
 * Convert any date/datetime string to IST time string (h:mm AM/PM format)
 * @param dateStr - ISO date string or datetime string
 * @returns Time string in h:mm AM/PM format in IST
 */
export function toISTTimeString(dateStr: string): string {
    const date = new Date(dateStr);
    // Get UTC time in milliseconds
    const utcTime = date.getTime() + (date.getTimezoneOffset() * 60 * 1000);
    // Add IST offset (5 hours 30 minutes)
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istTime = new Date(utcTime + istOffset);

    // Format as h:mm AM/PM
    let hours = istTime.getHours();
    const minutes = String(istTime.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12; // Convert to 12-hour format

    return `${hours}:${minutes} ${ampm}`;
}
