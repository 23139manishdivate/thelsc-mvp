'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';

interface OTPInputProps {
    /** Number of digits for the OTP (default: 6) */
    length?: number;
    /** Current OTP value */
    value: string;
    /** Called when value changes */
    onChange: (value: string) => void;
    /** Called when all digits are entered */
    onComplete?: (value: string) => void;
    /** Disable input interactions */
    disabled?: boolean;
    /** Error message to display */
    error?: string;
    /** Auto-focus on mount */
    autoFocus?: boolean;
}

/**
 * Beautiful 6-digit OTP Input Component
 * 
 * Features:
 * - Individual digit inputs with smooth focus transitions
 * - Paste support for convenience
 * - Keyboard navigation (backspace, arrows)
 * - Error state styling
 * - Auto-focus and auto-advance
 * - Accessible with proper ARIA attributes
 */
export function OTPInput({
    length = 6,
    value,
    onChange,
    onComplete,
    disabled = false,
    error,
    autoFocus = true,
}: OTPInputProps) {
    const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
    const [activeIndex, setActiveIndex] = useState(0);

    // Auto-focus first input on mount
    useEffect(() => {
        if (autoFocus && inputRefs.current[0]) {
            inputRefs.current[0]?.focus();
        }
    }, [autoFocus]);

    // Handle individual digit input
    const handleChange = useCallback((index: number, char: string) => {
        // Only allow numeric input
        if (!/^\d*$/.test(char)) return;

        const newValue = value.split('');
        newValue[index] = char;
        const joinedValue = newValue.join('').slice(0, length);
        onChange(joinedValue);

        // Auto-advance to next input
        if (char && index < length - 1) {
            inputRefs.current[index + 1]?.focus();
            setActiveIndex(index + 1);
        }

        // Trigger onComplete when all digits are entered
        if (joinedValue.length === length && onComplete) {
            onComplete(joinedValue);
        }
    }, [value, length, onChange, onComplete]);

    // Handle keyboard navigation
    const handleKeyDown = useCallback((index: number, e: React.KeyboardEvent) => {
        switch (e.key) {
            case 'Backspace':
                if (!value[index] && index > 0) {
                    // Move to previous input on backspace if current is empty
                    inputRefs.current[index - 1]?.focus();
                    setActiveIndex(index - 1);
                }
                break;
            case 'ArrowLeft':
                if (index > 0) {
                    inputRefs.current[index - 1]?.focus();
                    setActiveIndex(index - 1);
                }
                break;
            case 'ArrowRight':
                if (index < length - 1) {
                    inputRefs.current[index + 1]?.focus();
                    setActiveIndex(index + 1);
                }
                break;
        }
    }, [value, length]);

    // Handle paste for convenience
    const handlePaste = useCallback((e: React.ClipboardEvent) => {
        e.preventDefault();
        const pastedData = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);

        if (pastedData.length > 0) {
            onChange(pastedData);

            const nextIndex = Math.min(pastedData.length, length - 1);
            inputRefs.current[nextIndex]?.focus();
            setActiveIndex(nextIndex);

            // Trigger onComplete if paste fills all digits
            if (pastedData.length === length && onComplete) {
                onComplete(pastedData);
            }
        }
    }, [length, onChange, onComplete]);

    return (
        <div className="space-y-3">
            {/* OTP Input Grid */}
            <div className="flex gap-2 sm:gap-3 justify-center">
                {Array.from({ length }).map((_, index) => (
                    <input
                        key={index}
                        ref={(el) => { inputRefs.current[index] = el; }}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={1}
                        value={value[index] || ''}
                        onChange={(e) => handleChange(index, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        onPaste={handlePaste}
                        onFocus={() => setActiveIndex(index)}
                        disabled={disabled}
                        aria-label={`Digit ${index + 1} of ${length}`}
                        className={cn(
                            // Base styles
                            'w-11 h-14 sm:w-12 sm:h-16 text-center text-xl sm:text-2xl font-semibold rounded-xl border-2',
                            'transition-all duration-200 ease-out',
                            // Focus styles
                            'focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-background',
                            // Background
                            'bg-white dark:bg-[hsl(var(--card))]',
                            // State-based border and ring colors
                            error
                                ? 'border-red-500 focus:ring-red-500/40 focus:border-red-500'
                                : activeIndex === index
                                    ? 'border-[hsl(var(--primary))] ring-2 ring-[hsl(var(--primary))]/20 focus:ring-[hsl(var(--primary))]/40'
                                    : 'border-[hsl(var(--border))] focus:ring-[hsl(var(--primary))]/40 focus:border-[hsl(var(--primary))]',
                            // Value indication
                            value[index] && !error && 'border-[hsl(var(--primary))]/50',
                            // Disabled state
                            disabled && 'opacity-50 cursor-not-allowed bg-muted'
                        )}
                    />
                ))}
            </div>

            {/* Error Message */}
            {error && (
                <p className="text-center text-sm text-red-500 font-medium animate-in fade-in slide-in-from-top-1 duration-200">
                    {error}
                </p>
            )}

            {/* Helper Text */}
            <p className="text-center text-xs text-muted-foreground">
                Enter the {length}-digit code sent to your email
            </p>
        </div>
    );
}
