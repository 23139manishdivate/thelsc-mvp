'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { ChefHat, LogIn, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export default function VendorLoginPage() {
    const router = useRouter();
    const { login, isAuthenticated, role } = useAuth();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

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
                setError('Please enter both email and password');
                setIsLoading(false);
                return;
            }

            // Email format validation
            const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
            if (!emailRegex.test(email)) {
                setError('Please enter a valid email address');
                setIsLoading(false);
                return;
            }

            // Login request with vendor role
            const response = await api.login({ email, password, role: 'vendor' });

            // Save authentication data
            login(response.access_token, response.user, response.role);

            // Auto-subscribe vendor to push notifications (async, non-blocking)
            import('@/lib/push-notifications').then(({ autoSubscribeVendorToPush }) => {
                autoSubscribeVendorToPush();
            });

            // Redirect to vendor dashboard
            router.push('/vendor');
        } catch (err: any) {
            console.error('Login error:', err);
            const errorMessage = err.response?.data?.detail || err.message || 'Failed to login. Please try again.';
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
                        <ChefHat className="w-8 h-8" />
                    </div>
                    <h1 className="text-3xl font-bold text-[hsl(var(--foreground))] font-[var(--font-display)]">
                        Vendor Portal
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        Login to your vendor account
                    </p>
                </div>

                <Card className=" !rounded-4xl border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
                    <CardHeader className="pb-3">
                        <CardTitle>
                            <div className="flex items-center gap-2">
                                <LogIn className="w-5 h-5 text-[hsl(var(--primary))]" />
                                <span>Vendor Login</span>
                            </div>
                        </CardTitle>
                        <CardDescription className="text-[15px]">
                            Enter your vendor credentials to continue
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-2">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {/* Email Input */}
                            <Input
                                type="email"
                                label="Email Address"
                                placeholder="Enter your email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                error={error && !password ? error : ''}
                                required
                            />

                            {/* Password Input */}
                            <div className="relative">
                                <Input
                                    type={showPassword ? "text" : "password"}
                                    label="Password"
                                    placeholder="Enter your password"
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
                                Login as Vendor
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
                                    Don't have a vendor account?{' '}
                                    <Link href="/register?role=vendor" className="text-[hsl(var(--primary))] font-medium hover:underline">
                                        Register here
                                    </Link>
                                </p>
                                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                                    Are you a customer?{' '}
                                    <Link href="/login" className="text-[hsl(var(--primary))] font-medium hover:underline">
                                        Customer Login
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
