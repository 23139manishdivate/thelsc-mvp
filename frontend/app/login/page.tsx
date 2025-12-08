'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { UtensilsCrossed, LogIn, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export default function LoginPage() {
    const t = useTranslations();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { login, isAuthenticated, role } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    // Redirect to vendor login if role=vendor query param is present
    // Use searchParams.toString() to avoid infinite re-renders (searchParams object reference changes on every render)
    useEffect(() => {
        const roleParam = searchParams.get('role');
        if (roleParam === 'vendor') {
            router.replace('/vendor/login');
        }
    }, [searchParams.toString(), router]); // Fixed: use toString() instead of searchParams object

    // Redirect if already authenticated
    useEffect(() => {
        if (isAuthenticated && role) {
            router.push(role === 'vendor' ? '/vendor' : '/customer');
        }
    }, [isAuthenticated, role, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);

        try {
            // Validate inputs
            if (!email || !password) {
                setError(t('auth.login.errors.requiredFields'));
                setIsLoading(false);
                return;
            }

            // Email format validation
            const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
            if (!emailRegex.test(email)) {
                setError(t('auth.login.errors.invalidEmail'));
                setIsLoading(false);
                return;
            }

            // Login request
            const response = await api.login({ email, password, role: 'customer' });

            // Save authentication data
            login(response.access_token, response.user, response.role);

            // Redirect to appropriate dashboard
            router.push(response.role === 'vendor' ? '/vendor' : '/customer');
        } catch (err: any) {
            console.error('Login error:', err);
            const errorMessage = err.response?.data?.detail || err.message || t('auth.login.errors.loginFailed');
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
                        {t('auth.login.title')}
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        {t('auth.login.subtitle')}
                    </p>
                </div>

                <Card className=" !rounded-4xl border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
                    <CardHeader className="pb-3">
                        <CardTitle>
                            <div className="flex items-center gap-2">
                                <LogIn className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <span>{t('auth.login.cardTitle')}</span>
                            </div>
                        </CardTitle>
                        <CardDescription className="text-[15px]">
                            {t('auth.login.cardDescription')}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-2">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {/* Email Input */}
                            <Input
                                type="email"
                                label={t('auth.login.emailLabel')}
                                placeholder={t('auth.login.emailPlaceholder')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                error={error && !password ? error : ''}
                                required
                            />

                            {/* Password Input */}
                            <div className="relative">
                                <Input
                                    type={showPassword ? "text" : "password"}
                                    label={t('auth.login.passwordLabel')}
                                    placeholder={t('auth.login.passwordPlaceholder')}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    error={error && password ? error : ''}
                                    required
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

                            {/* General Error */}
                            {error && email && password && (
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
                                {t('auth.login.buttonText')}
                            </Button>

                            {/* Forgot Password Link */}
                            <div className="text-center mt-2">
                                <Link href="/forgot-password" className="text-base text-[hsl(var(--primary))] font-medium hover:underline">
                                    Forgot Password?
                                </Link>
                            </div>

                            {/* Register Link */}
                            <div className="text-center space-y-2">
                                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                    {t('auth.login.noAccount')}{' '}
                                    <Link href="/register" className="text-[hsl(var(--primary))] font-medium hover:underline">
                                        {t('auth.login.registerLink')}
                                    </Link>
                                </p>
                                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                    {t('auth.login.vendorQuestion')}{' '}
                                    <Link href="/vendor/login" className="text-[hsl(var(--primary))] font-medium hover:underline">
                                        {t('auth.login.vendorLink')}
                                    </Link>
                                </p>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
