'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { UtensilsCrossed, Mail, ArrowLeft, CheckCircle2, Copy, Check } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ForgotPasswordPage() {
    const t = useTranslations();
    const router = useRouter();

    const [email, setEmail] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [resetLink, setResetLink] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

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

            // Request password reset
            const response = await api.forgotPassword({ email });

            setSuccess(true);
            // In development mode, the API returns the reset link
            if (response.reset_link) {
                setResetLink(response.reset_link);
            }
        } catch (err: any) {
            console.error('Forgot password error:', err);
            const errorMessage = err.response?.data?.detail || err.message || t('auth.forgotPassword.errors.requestFailed');
            setError(typeof errorMessage === 'string' ? errorMessage : JSON.stringify(errorMessage));
        } finally {
            setIsLoading(false);
        }
    };

    const copyToClipboard = async () => {
        if (resetLink) {
            try {
                await navigator.clipboard.writeText(resetLink);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            } catch (err) {
                console.error('Failed to copy:', err);
            }
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))] px-4 py-12">
            <div className="w-full max-w-md animate-fade-in">
                {/* Logo/Brand */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[hsl(var(--primary))] text-white mb-4">
                        <UtensilsCrossed className="w-8 h-8" />
                    </div>
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        {t('auth.forgotPassword.title')}
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        {t('auth.forgotPassword.subtitle')}
                    </p>
                </div>

                <Card className=" !rounded-4xl border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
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
                                        <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-green-800 dark:text-green-200">
                                                {t('auth.forgotPassword.success.title')}
                                            </p>
                                            <p className="text-sm text-green-700 dark:text-green-300 mt-1">
                                                {t('auth.forgotPassword.success.message')}
                                            </p>
                                            {/* Show reset link in development mode */}
                                            {resetLink && (
                                                <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md">
                                                    <p className="text-xs font-medium text-blue-800 dark:text-blue-200 mb-2">
                                                        Development Mode - Reset Link:
                                                    </p>
                                                    <div className="flex items-center gap-2">
                                                        <a
                                                            href={resetLink}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-xs text-blue-600 dark:text-blue-400 break-all hover:underline flex-1"
                                                        >
                                                            {resetLink}
                                                        </a>
                                                        <button
                                                            onClick={copyToClipboard}
                                                            className="p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-800 rounded transition-colors"
                                                            title="Copy link"
                                                        >
                                                            {copied ? (
                                                                <Check className="w-4 h-4" />
                                                            ) : (
                                                                <Copy className="w-4 h-4" />
                                                            )}
                                                        </button>
                                                    </div>
                                                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-2">
                                                        Click the link above or copy it to reset your password
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-center space-y-2">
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

