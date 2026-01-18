'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSignIn } from '@clerk/nextjs';
import { useRouter, useSearchParams } from 'next/navigation';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { OTPInput } from '@/components/auth/OTPInput';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Lock, CheckCircle2, XCircle, ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { validatePassword } from '@/lib/validation/password';

/**
 * Reset Password Page using Clerk's Password Reset Flow
 * 
 * Flow:
 * 1. User receives a 6-digit code via email (from forgot-password page)
 * 2. User enters the code and new password
 * 3. Password is reset via Clerk
 * 4. User is redirected to login
 */
function ResetPasswordContent() {
    const t = useTranslations();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { isLoaded, signIn, setActive } = useSignIn();

    // Form state
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [email, setEmail] = useState('');

    useEffect(() => {
        // Get email from URL query parameter (passed from forgot-password page)
        const emailParam = searchParams.get('email');
        if (emailParam) {
            setEmail(emailParam);
        }
    }, [searchParams]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess(false);

        // Validation
        if (!code || code.length !== 6) {
            setError('Please enter the 6-digit code from your email');
            return;
        }

        if (!password || !confirmPassword) {
            setError(t('auth.resetPassword.errors.passwordRequired'));
            return;
        }

        // Validate password with our custom validator
        const passwordValidation = validatePassword(password);
        if (!passwordValidation.isValid) {
            setError(passwordValidation.errors[0] || 'Password does not meet requirements');
            return;
        }

        if (password !== confirmPassword) {
            setError(t('auth.resetPassword.errors.passwordsDoNotMatch'));
            return;
        }

        if (!isLoaded || !signIn) {
            setError('Authentication service is loading. Please wait.');
            return;
        }

        setIsLoading(true);

        try {
            // Attempt to reset the password with Clerk
            const result = await signIn.attemptFirstFactor({
                strategy: 'reset_password_email_code',
                code,
                password,
            });

            if (result.status === 'complete') {
                setSuccess(true);

                // Set the active session if one was created
                if (result.createdSessionId) {
                    await setActive({ session: result.createdSessionId });
                }

                // Redirect to login after 3 seconds
                setTimeout(() => {
                    router.push('/login');
                }, 3000);
            } else if (result.status === 'needs_second_factor') {
                // 2FA would be handled here
                setError('Two-factor authentication is required. Please contact support.');
            } else {
                setError('Password reset incomplete. Please try again.');
            }
        } catch (err: unknown) {
            console.error('Reset password error:', err);

            const clerkError = err as { errors?: { code?: string; message?: string }[] };
            const errorCode = clerkError.errors?.[0]?.code;

            // Handle specific Clerk errors
            if (errorCode === 'form_code_incorrect') {
                setError('Incorrect code. Please check and try again.');
            } else if (errorCode === 'verification_expired') {
                setError('Code has expired. Please request a new one.');
            } else if (errorCode === 'form_password_pwned') {
                setError('This password has been compromised. Please choose a different one.');
            } else if (errorCode === 'form_password_validation_failed') {
                setError('Password does not meet requirements. Please check the requirements below.');
            } else if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError(t('auth.resetPassword.errors.resetFailed'));
            }
        } finally {
            setIsLoading(false);
        }
    };

    // Handle code input change
    const handleCodeChange = (value: string) => {
        setCode(value);
        setError('');
    };

    // Show loading state while Clerk loads
    if (!isLoaded) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))]">
                <Loader2 className="w-8 h-8 animate-spin text-[hsl(var(--primary))]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))] px-4 py-12">
            <div className="w-full max-w-md animate-fade-in">
                {/* Logo/Brand */}
                <div className="text-center mb-8">
                    <h1 className="text-3xl text-[hsl(var(--foreground))] font-(--font-display)">
                        {t('auth.resetPassword.title')}
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        {t('auth.resetPassword.subtitle')}
                    </p>
                </div>

                <Card className="rounded-4xl! border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
                    <CardHeader className="pb-3">
                        <CardTitle>
                            <div className="flex items-center gap-2">
                                <Lock className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <span>{t('auth.resetPassword.cardTitle')}</span>
                            </div>
                        </CardTitle>
                        <CardDescription className="text-[15px]">
                            {email ? `Enter the code sent to ${email}` : t('auth.resetPassword.cardDescription')}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-2">
                        {success ? (
                            <div className="space-y-4">
                                <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-md">
                                    <div className="flex items-start gap-3">
                                        <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5 shrink-0" />
                                        <div>
                                            <p className="text-sm font-medium text-green-800 dark:text-green-200">
                                                {t('auth.resetPassword.success.title')}
                                            </p>
                                            <p className="text-sm text-green-700 dark:text-green-300 mt-1">
                                                {t('auth.resetPassword.success.message')}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-center">
                                    <Link href="/login">
                                        <Button className="w-full">
                                            {t('auth.resetPassword.goToLogin')}
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-6">
                                {/* Verification Code */}
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-[hsl(var(--foreground))]">
                                        Verification Code
                                    </label>
                                    <OTPInput
                                        value={code}
                                        onChange={handleCodeChange}
                                        onComplete={() => { }}
                                        error=""
                                        disabled={isLoading}
                                        autoFocus
                                    />
                                    <p className="text-xs text-[hsl(var(--muted-foreground))]">
                                        Enter the 6-digit code sent to your email
                                    </p>
                                </div>

                                {/* New Password Input */}
                                <PasswordInput
                                    label={t('auth.resetPassword.passwordLabel')}
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        setError('');
                                    }}
                                    showStrengthIndicator
                                    required
                                    disabled={isLoading}
                                    autoComplete="new-password"
                                    placeholder={t('auth.resetPassword.passwordPlaceholder')}
                                />

                                {/* Confirm Password Input */}
                                <div className="space-y-2">
                                    <PasswordInput
                                        label={t('auth.resetPassword.confirmPasswordLabel')}
                                        value={confirmPassword}
                                        onChange={(e) => {
                                            setConfirmPassword(e.target.value);
                                            setError('');
                                        }}
                                        error={password && confirmPassword && password !== confirmPassword
                                            ? 'Passwords do not match'
                                            : ''
                                        }
                                        required
                                        disabled={isLoading}
                                        autoComplete="new-password"
                                        placeholder={t('auth.resetPassword.confirmPasswordPlaceholder')}
                                    />
                                </div>

                                {/* Error Message */}
                                {error && (
                                    <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
                                        <div className="flex items-start gap-2">
                                            <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                                            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Submit Button */}
                                <Button
                                    type="submit"
                                    className="w-full"
                                    isLoading={isLoading}
                                    disabled={isLoading || code.length !== 6 || !password || !confirmPassword}
                                >
                                    {t('auth.resetPassword.buttonText')}
                                </Button>

                                {/* Back to Login Link */}
                                <div className="text-center">
                                    <Link href="/login" className="text-sm text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] inline-flex items-center gap-1">
                                        <ArrowLeft className="w-4 h-4" />
                                        {t('auth.resetPassword.backToLogin')}
                                    </Link>
                                </div>
                            </form>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

// Wrap in Suspense for useSearchParams
export default function ResetPasswordPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))]">
                <Loader2 className="w-8 h-8 animate-spin text-[hsl(var(--primary))]" />
            </div>
        }>
            <ResetPasswordContent />
        </Suspense>
    );
}
