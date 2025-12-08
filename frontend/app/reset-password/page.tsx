'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { UtensilsCrossed, Lock, Eye, EyeOff, CheckCircle2, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function ResetPasswordPage() {
    const t = useTranslations();
    const router = useRouter();
    const searchParams = useSearchParams();

    const [token, setToken] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        // Get token from URL query parameter
        const tokenParam = searchParams.get('token');
        if (tokenParam) {
            setToken(tokenParam);
        } else {
            setError(t('auth.resetPassword.errors.noToken'));
        }
    }, [searchParams, t]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess(false);

        // Validation
        if (!token) {
            setError(t('auth.resetPassword.errors.noToken'));
            return;
        }

        if (!password || !confirmPassword) {
            setError(t('auth.resetPassword.errors.passwordRequired'));
            return;
        }

        if (password.length < 6) {
            setError(t('auth.resetPassword.errors.passwordTooShort'));
            return;
        }

        if (password !== confirmPassword) {
            setError(t('auth.resetPassword.errors.passwordsDoNotMatch'));
            return;
        }

        setIsLoading(true);

        try {
            // Reset password
            await api.resetPassword({ token, new_password: password });

            setSuccess(true);
            // Redirect to login after 3 seconds
            setTimeout(() => {
                router.push('/login');
            }, 3000);
        } catch (err: any) {
            console.error('Reset password error:', err);
            const errorMessage = err.response?.data?.detail || err.message || t('auth.resetPassword.errors.resetFailed');
            setError(typeof errorMessage === 'string' ? errorMessage : JSON.stringify(errorMessage));
        } finally {
            setIsLoading(false);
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
                        {t('auth.resetPassword.title')}
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        {t('auth.resetPassword.subtitle')}
                    </p>
                </div>

                <Card className=" !rounded-4xl border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
                    <CardHeader className="pb-3">
                        <CardTitle>
                            <div className="flex items-center gap-2">
                                <Lock className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <span>{t('auth.resetPassword.cardTitle')}</span>
                            </div>
                        </CardTitle>
                        <CardDescription className="text-[15px]">
                            {t('auth.resetPassword.cardDescription')}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-2">
                        {success ? (
                            <div className="space-y-4">
                                <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-md">
                                    <div className="flex items-start gap-3">
                                        <CheckCircle2 className="w-5 h-5 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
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
                            <form onSubmit={handleSubmit} className="space-y-4">
                                {/* Password Input */}
                                <div className="relative">
                                    <Input
                                        type={showPassword ? "text" : "password"}
                                        label={t('auth.resetPassword.passwordLabel')}
                                        placeholder={t('auth.resetPassword.passwordPlaceholder')}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        error={error && !confirmPassword ? error : ''}
                                        required
                                        disabled={isLoading || !token}
                                        className="pr-10"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-3 top-[2.5rem] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                    >
                                        {showPassword ? (
                                            <EyeOff className="w-5 h-5" />
                                        ) : (
                                            <Eye className="w-5 h-5" />
                                        )}
                                    </button>
                                </div>

                                {/* Confirm Password Input */}
                                <div className="relative">
                                    <Input
                                        type={showConfirmPassword ? "text" : "password"}
                                        label={t('auth.resetPassword.confirmPasswordLabel')}
                                        placeholder={t('auth.resetPassword.confirmPasswordPlaceholder')}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        error={error && confirmPassword ? error : ''}
                                        required
                                        disabled={isLoading || !token}
                                        className="pr-10"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                        className="absolute right-3 top-[2.5rem] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
                                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                                    >
                                        {showConfirmPassword ? (
                                            <EyeOff className="w-5 h-5" />
                                        ) : (
                                            <Eye className="w-5 h-5" />
                                        )}
                                    </button>
                                </div>

                                {/* Error Message */}
                                {error && password && confirmPassword && (
                                    <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
                                        <div className="flex items-start gap-2">
                                            <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                                            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Token Error */}
                                {!token && (
                                    <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
                                        <div className="flex items-start gap-2">
                                            <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                                            <div>
                                                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                                                <p className="text-sm text-red-600 dark:text-red-400 mt-1">
                                                    {t('auth.resetPassword.errors.invalidLink')}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Submit Button */}
                                <Button
                                    type="submit"
                                    className="w-full"
                                    isLoading={isLoading}
                                    disabled={isLoading || !token}
                                >
                                    {t('auth.resetPassword.buttonText')}
                                </Button>

                                {/* Back to Login Link */}
                                <div className="text-center">
                                    <Link href="/login" className="text-sm text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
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

