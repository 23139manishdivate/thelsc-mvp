'use client';

import React, { useState } from 'react';
import { useSignIn } from '@clerk/nextjs';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Mail, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

/**
 * Forgot Password Page using Clerk's Password Reset Flow
 * 
 * Flow:
 * 1. User enters their email
 * 2. Clerk sends a reset code to their email
 * 3. User is redirected to reset-password page to enter code and new password
 */
export default function ForgotPasswordPage() {
    const t = useTranslations();
    const { isLoaded, signIn } = useSignIn();

    const [email, setEmail] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess(false);
        setIsLoading(true);

        try {
            // Validate email
            if (!email) {
                setError(t('auth.forgotPassword.errors.emailRequired'));
                setIsLoading(false);
                return;
            }

            // Email format validation
            const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
            if (!emailRegex.test(email)) {
                setError(t('auth.forgotPassword.errors.invalidEmail'));
                setIsLoading(false);
                return;
            }

            if (!isLoaded || !signIn) {
                setError('Authentication service is loading. Please wait.');
                setIsLoading(false);
                return;
            }

            // Start the password reset flow with Clerk
            // This creates a sign-in attempt and sends reset code
            await signIn.create({
                strategy: 'reset_password_email_code',
                identifier: email,
            });

            setSuccess(true);
        } catch (err: unknown) {
            console.error('Forgot password error:', err);

            const clerkError = err as { errors?: { code?: string; message?: string }[] };
            const errorCode = clerkError.errors?.[0]?.code;

            // Handle specific Clerk errors
            if (errorCode === 'form_identifier_not_found') {
                // Don't reveal if email exists or not for security
                // Still show success message
                setSuccess(true);
            } else if (errorCode === 'form_password_not_allowed') {
                // User doesn't have password auth enabled
                setError('This account uses a different sign-in method. Please try signing in with Google.');
            } else if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError(t('auth.forgotPassword.errors.requestFailed'));
            }
        } finally {
            setIsLoading(false);
        }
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
                        {t('auth.forgotPassword.title')}
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        {t('auth.forgotPassword.subtitle')}
                    </p>
                </div>

                <Card className="rounded-4xl! border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
                    <CardHeader className="pb-3">
                        <CardTitle>
                            <div className="flex items-center gap-2">
                                <Mail className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <span>{t('auth.forgotPassword.cardTitle')}</span>
                            </div>
                        </CardTitle>
                        <CardDescription className="text-[15px]">
                            {t('auth.forgotPassword.cardDescription')}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-2">
                        {success ? (
                            <div className="space-y-4">
                                <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-md">
                                    <div className="flex items-start gap-3">
                                        <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5 shrink-0" />
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-green-800 dark:text-green-200">
                                                {t('auth.forgotPassword.success.title')}
                                            </p>
                                            <p className="text-sm text-green-700 dark:text-green-300 mt-1">
                                                If an account exists with this email, you will receive a password reset code.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                {/* Link to reset password page */}
                                <div className="text-center space-y-3">
                                    <Link href={`/reset-password?email=${encodeURIComponent(email)}`}>
                                        <Button className="w-full">
                                            Enter Reset Code
                                        </Button>
                                    </Link>
                                    <Link href="/login">
                                        <Button variant="outline" className="w-full">
                                            <ArrowLeft className="w-4 h-4 mr-2" />
                                            {t('auth.forgotPassword.backToLogin')}
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-4">
                                {/* Email Input */}
                                <Input
                                    type="email"
                                    label={t('auth.forgotPassword.emailLabel')}
                                    placeholder={t('auth.forgotPassword.emailPlaceholder')}
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    error={error}
                                    required
                                    disabled={isLoading}
                                    autoFocus
                                />

                                {/* Error Message */}
                                {error && (
                                    <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
                                        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                                    </div>
                                )}

                                {/* Submit Button */}
                                <Button
                                    type="submit"
                                    className="w-full"
                                    isLoading={isLoading}
                                    disabled={isLoading}
                                >
                                    {t('auth.forgotPassword.buttonText')}
                                </Button>

                                {/* Back to Login Link */}
                                <div className="text-center">
                                    <Link href="/login" className="text-sm text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] inline-flex items-center gap-1">
                                        <ArrowLeft className="w-4 h-4" />
                                        {t('auth.forgotPassword.backToLogin')}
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
