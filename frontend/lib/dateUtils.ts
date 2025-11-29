/**
 * Get current date in IST (Indian Standard Time) timezone
 * Returns date string in YYYY-MM-DD format
 */
export function getISTDateString(): string {
    // IST is UTC+5:30
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000; // 5 hours 30 minutes in milliseconds
    const istTime = new Date(now.getTime() + istOffset);

    // Format as YYYY-MM-DD
    return istTime.toISOString().split('T')[0];
}

/**
 * Get IST date for a given offset in days
 * @param daysOffset - Number of days to offset (negative for past, positive for future)
 * @returns Date string in YYYY-MM-DD format
 */
export function getISTDateWithOffset(daysOffset: number): string {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000; // IST offset
    const dayOffset = daysOffset * 24 * 60 * 60 * 1000; // Day offset in milliseconds
    const istTime = new Date(now.getTime() + istOffset + dayOffset);

    return istTime.toISOString().split('T')[0];
}
