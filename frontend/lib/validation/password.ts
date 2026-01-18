/**
 * Password Validation Utilities
 * 
 * Provides comprehensive password validation with strength scoring
 * and user-friendly feedback messages.
 */

// Common passwords that should be rejected
// This is a subset - Clerk also checks against HaveIBeenPwned
const COMMON_PASSWORDS = [
    'password', 'password1', 'password123', '12345678', '123456789',
    'qwerty123', 'qwertyui', 'letmein1', 'welcome1', 'admin123',
    'iloveyou', 'sunshine', 'princess', 'football', 'baseball',
    'monkey123', 'dragon12', 'master12', 'shadow12', 'michael1',
    'jennifer', 'trustno1', 'whatever', 'password!', 'abc12345',
    'abcd1234', 'pass1234', 'asdf1234', 'zxcv1234', '1234abcd',
    'thelsc123', 'thelsc12', 'customer', 'vendor12', 'tiffin12',
];

export interface PasswordValidationResult {
    /** Whether the password meets all requirements */
    isValid: boolean;
    /** Strength score from 0 (very weak) to 4 (very strong) */
    score: number;
    /** List of validation errors */
    errors: string[];
    /** Helpful suggestions for improvement */
    suggestions: string[];
}

export interface PasswordRequirement {
    id: string;
    label: string;
    met: boolean;
}

// Password constraints
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

/**
 * Check if a password is in the common passwords list
 */
export function isCommonPassword(password: string): boolean {
    const lowerPassword = password.toLowerCase();
    return COMMON_PASSWORDS.some(common =>
        lowerPassword === common ||
        lowerPassword.includes(common) ||
        common.includes(lowerPassword)
    );
}

/**
 * Get individual password requirements with their met status
 */
export function getPasswordRequirements(password: string): PasswordRequirement[] {
    return [
        {
            id: 'length',
            label: `At least ${PASSWORD_MIN_LENGTH} characters`,
            met: password.length >= PASSWORD_MIN_LENGTH,
        },
        {
            id: 'uppercase',
            label: 'One uppercase letter (A-Z)',
            met: /[A-Z]/.test(password),
        },
        {
            id: 'lowercase',
            label: 'One lowercase letter (a-z)',
            met: /[a-z]/.test(password),
        },
        {
            id: 'number',
            label: 'One number (0-9)',
            met: /[0-9]/.test(password),
        },
    ];
}

/**
 * Validate a password and return detailed results
 */
export function validatePassword(password: string): PasswordValidationResult {
    const errors: string[] = [];
    const suggestions: string[] = [];
    let score = 0;

    // Empty check
    if (!password) {
        return {
            isValid: false,
            score: 0,
            errors: ['Password is required'],
            suggestions: [],
        };
    }

    // Length validation
    if (password.length < PASSWORD_MIN_LENGTH) {
        errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    } else {
        score += 1;
        // Bonus for longer passwords
        if (password.length >= 12) score += 0.5;
        if (password.length >= 16) score += 0.5;
    }

    // Max length check
    if (password.length > PASSWORD_MAX_LENGTH) {
        errors.push(`Password must be less than ${PASSWORD_MAX_LENGTH} characters`);
    }

    // Uppercase check
    if (!/[A-Z]/.test(password)) {
        errors.push('Password must contain at least one uppercase letter');
    } else {
        score += 0.5;
    }

    // Lowercase check
    if (!/[a-z]/.test(password)) {
        errors.push('Password must contain at least one lowercase letter');
    } else {
        score += 0.5;
    }

    // Number check
    if (!/[0-9]/.test(password)) {
        errors.push('Password must contain at least one number');
    } else {
        score += 0.5;
    }

    // Special character check (bonus, not required)
    if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password)) {
        score += 0.5;
    } else {
        suggestions.push('Add special characters (!@#$%^&*) for extra security');
    }

    // Check for variety (not all same type)
    const hasVarietyBonus =
        /[A-Z]/.test(password) &&
        /[a-z]/.test(password) &&
        /[0-9]/.test(password);
    if (hasVarietyBonus) {
        score += 0.5;
    }

    // Common password check
    if (isCommonPassword(password)) {
        errors.push('This password is too common. Please choose a stronger one.');
        score = Math.max(0, score - 2); // Penalty for common passwords
    }

    // Sequential characters check (e.g., "abc", "123")
    if (/(.)\1{2,}/.test(password)) {
        suggestions.push('Avoid repeating characters');
        score = Math.max(0, score - 0.5);
    }

    // Keyboard patterns check
    const keyboardPatterns = ['qwerty', 'asdfgh', 'zxcvbn', '123456', 'abcdef'];
    if (keyboardPatterns.some(pattern => password.toLowerCase().includes(pattern))) {
        suggestions.push('Avoid keyboard patterns');
        score = Math.max(0, score - 0.5);
    }

    return {
        isValid: errors.length === 0,
        score: Math.min(4, Math.floor(score)),
        errors,
        suggestions,
    };
}

/**
 * Get a human-readable label for the password strength score
 */
export function getPasswordStrengthLabel(score: number): string {
    switch (score) {
        case 0: return 'Very Weak';
        case 1: return 'Weak';
        case 2: return 'Fair';
        case 3: return 'Strong';
        case 4: return 'Very Strong';
        default: return 'Unknown';
    }
}

/**
 * Get the Tailwind CSS color class for the password strength score
 */
export function getPasswordStrengthColor(score: number): string {
    switch (score) {
        case 0: return 'bg-red-500';
        case 1: return 'bg-orange-500';
        case 2: return 'bg-yellow-500';
        case 3: return 'bg-lime-500';
        case 4: return 'bg-green-500';
        default: return 'bg-gray-500';
    }
}

/**
 * Get the text color class for the password strength score
 */
export function getPasswordStrengthTextColor(score: number): string {
    switch (score) {
        case 0: return 'text-red-400';
        case 1: return 'text-orange-400';
        case 2: return 'text-yellow-400';
        case 3: return 'text-lime-400';
        case 4: return 'text-green-400';
        default: return 'text-gray-400';
    }
}

/**
 * Check if passwords match
 */
export function doPasswordsMatch(password: string, confirmPassword: string): boolean {
    return password === confirmPassword && password.length > 0;
}

/**
 * Get a secure error message that doesn't leak information
 * Used for login attempts where we don't want to reveal if email exists
 */
export function getSecureAuthErrorMessage(errorCode?: string): string {
    // Map all authentication errors to generic messages
    const secureMessages: Record<string, string> = {
        'form_identifier_not_found': 'Invalid email or password',
        'form_password_incorrect': 'Invalid email or password',
        'form_password_pwned': 'This password has been compromised. Please choose a different one.',
        'form_password_validation_failed': 'Password does not meet requirements',
        'form_identifier_exists': 'An account with this email already exists',
        'too_many_requests': 'Too many attempts. Please try again later.',
        'session_exists': 'You are already signed in',
        'form_code_incorrect': 'Incorrect verification code',
        'verification_expired': 'Verification code has expired. Please request a new one.',
        'verification_failed': 'Verification failed. Please try again.',
    };

    return secureMessages[errorCode || ''] || 'Authentication failed. Please try again.';
}
