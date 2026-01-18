'use client';

import React, { useState, useMemo } from 'react';
import { Eye, EyeOff, Check, X } from 'lucide-react';
import Input from '@/components/ui/input';
import {
    validatePassword,
    getPasswordRequirements,
    getPasswordStrengthLabel,
    getPasswordStrengthColor,
    getPasswordStrengthTextColor,
} from '@/lib/validation/password';
import { cn } from '@/lib/utils';

interface PasswordInputProps {
    /** Input label */
    label: string;
    /** Current password value */
    value: string;
    /** Change handler */
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
    /** Error message to display */
    error?: string;
    /** Show password strength indicator and requirements checklist */
    showStrengthIndicator?: boolean;
    /** Placeholder text */
    placeholder?: string;
    /** Whether the field is required */
    required?: boolean;
    /** Whether the field is disabled */
    disabled?: boolean;
    /** Autocomplete attribute */
    autoComplete?: string;
    /** Additional CSS classes */
    className?: string;
    /** Input name attribute */
    name?: string;
    /** Input id attribute */
    id?: string;
}

/**
 * Password input component with show/hide toggle and optional strength indicator.
 * 
 * Features:
 * - Show/hide password toggle
 * - Password strength meter (4-bar indicator)
 * - Strength label (Very Weak to Very Strong)
 * - Requirements checklist with real-time validation
 */
export function PasswordInput({
    label,
    value,
    onChange,
    error,
    showStrengthIndicator = false,
    placeholder = '••••••••',
    required = false,
    disabled = false,
    autoComplete = 'new-password',
    className,
    name,
    id,
}: PasswordInputProps) {
    const [showPassword, setShowPassword] = useState(false);

    // Memoize validation results to avoid recalculating on every render
    const validation = useMemo(() => {
        if (!showStrengthIndicator || !value) return null;
        return validatePassword(value);
    }, [showStrengthIndicator, value]);

    const requirements = useMemo(() => {
        if (!showStrengthIndicator) return [];
        return getPasswordRequirements(value);
    }, [showStrengthIndicator, value]);

    return (
        <div className="space-y-2">
            {/* Password Input with Toggle */}
            <div className="relative">
                <Input
                    type={showPassword ? 'text' : 'password'}
                    label={label}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    required={required}
                    disabled={disabled}
                    autoComplete={autoComplete}
                    error={error}
                    name={name}
                    id={id}
                    className={cn('pr-12', className)}
                />

                {/* Show/Hide Toggle Button */}
                <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={disabled}
                    className={cn(
                        'absolute right-3 top-[38px] p-1 rounded-md transition-colors',
                        'text-white/40 hover:text-white/70 focus:text-white/70',
                        'focus:outline-none focus:ring-2 focus:ring-emerald-500/50',
                        disabled && 'opacity-50 cursor-not-allowed'
                    )}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                >
                    {showPassword ? (
                        <EyeOff className="w-5 h-5" />
                    ) : (
                        <Eye className="w-5 h-5" />
                    )}
                </button>
            </div>

            {/* Password Strength Indicator */}
            {showStrengthIndicator && value && (
                <div className="space-y-3 pt-1">
                    {/* Strength Bar */}
                    <div className="space-y-1.5">
                        <div className="flex gap-1">
                            {[0, 1, 2, 3].map((barIndex) => (
                                <div
                                    key={barIndex}
                                    className={cn(
                                        'h-1.5 flex-1 rounded-full transition-all duration-300',
                                        barIndex <= (validation?.score || 0) - 1
                                            ? getPasswordStrengthColor(validation?.score || 0)
                                            : 'bg-white/10'
                                    )}
                                />
                            ))}
                        </div>

                        {/* Strength Label */}
                        <p className={cn(
                            'text-xs font-medium transition-colors',
                            getPasswordStrengthTextColor(validation?.score || 0)
                        )}>
                            {getPasswordStrengthLabel(validation?.score || 0)}
                        </p>
                    </div>

                    {/* Requirements Checklist */}
                    <ul className="space-y-1.5">
                        {requirements.map((req) => (
                            <li
                                key={req.id}
                                className="flex items-center gap-2 text-xs"
                            >
                                {req.met ? (
                                    <Check className="w-3.5 h-3.5 text-green-400 shrink-0" />
                                ) : (
                                    <X className="w-3.5 h-3.5 text-white/25 shrink-0" />
                                )}
                                <span
                                    className={cn(
                                        'transition-colors',
                                        req.met ? 'text-green-400' : 'text-white/40'
                                    )}
                                >
                                    {req.label}
                                </span>
                            </li>
                        ))}
                    </ul>

                    {/* Suggestions (if any) */}
                    {validation?.suggestions && validation.suggestions.length > 0 && (
                        <div className="pt-1">
                            {validation.suggestions.map((suggestion, index) => (
                                <p
                                    key={index}
                                    className="text-xs text-white/40 flex items-center gap-1.5"
                                >
                                    <span className="text-amber-400">💡</span>
                                    {suggestion}
                                </p>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * Simple password input without strength indicator.
 * Used for sign-in and confirm password fields.
 */
export function SimplePasswordInput({
    label,
    value,
    onChange,
    error,
    placeholder = '••••••••',
    required = false,
    disabled = false,
    autoComplete = 'current-password',
    className,
    name,
    id,
}: Omit<PasswordInputProps, 'showStrengthIndicator'>) {
    const [showPassword, setShowPassword] = useState(false);

    return (
        <div className="relative">
            <Input
                type={showPassword ? 'text' : 'password'}
                label={label}
                value={value}
                onChange={onChange}
                placeholder={placeholder}
                required={required}
                disabled={disabled}
                autoComplete={autoComplete}
                error={error}
                name={name}
                id={id}
                className={cn('pr-12', className)}
            />

            {/* Show/Hide Toggle Button */}
            <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                disabled={disabled}
                className={cn(
                    'absolute right-3 top-[38px] p-1 rounded-md transition-colors',
                    'text-white/40 hover:text-white/70 focus:text-white/70',
                    'focus:outline-none focus:ring-2 focus:ring-emerald-500/50',
                    disabled && 'opacity-50 cursor-not-allowed'
                )}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
            >
                {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                ) : (
                    <Eye className="w-5 h-5" />
                )}
            </button>
        </div>
    );
}

export default PasswordInput;
