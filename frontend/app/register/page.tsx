'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import api from '@/lib/api';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { UtensilsCrossed, UserPlus, ChefHat, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export default function RegisterPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { login, isAuthenticated, role } = useAuth();

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
    });
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [selectedRole, setSelectedRole] = useState<'customer' | 'vendor'>('customer');
    const [isLoading, setIsLoading] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    // Get role from URL query parameter
    // Use searchParams.toString() to avoid infinite re-renders (searchParams object reference changes on every render)
    useEffect(() => {
        const roleParam = searchParams.get('role');
        if (roleParam === 'vendor') {
            setSelectedRole('vendor');
        }
    }, [searchParams.toString()]); // Fixed: use toString() instead of searchParams object

    // Redirect if already authenticated
    useEffect(() => {
        if (isAuthenticated && role) {
            router.push(role === 'vendor' ? '/vendor' : '/customer');
        }
    }, [isAuthenticated, role, router]);

    const validateForm = (): boolean => {
        const newErrors: Record<string, string> = {};

        // Name validation
        if (!formData.name.trim()) {
            newErrors.name = 'Name is required';
        } else if (formData.name.trim().length < 2) {
            newErrors.name = 'Name must be at least 2 characters';
        }

        // Email validation
        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!formData.email) {
            newErrors.email = 'Email is required';
        } else if (!emailRegex.test(formData.email)) {
            newErrors.email = 'Invalid email format';
        }

        // Phone validation
        if (!formData.phone) {
            newErrors.phone = 'Phone number is required';
        } else if (!/^\d{10}$/.test(formData.phone)) {
            newErrors.phone = 'Phone number must be exactly 10 digits';
        }

        // Password validation
        if (!formData.password) {
            newErrors.password = 'Password is required';
        } else if (formData.password.length < 6) {
            newErrors.password = 'Password must be at least 6 characters';
        }

        // Confirm password validation
        if (!formData.confirmPassword) {
            newErrors.confirmPassword = 'Please confirm your password';
        } else if (formData.password !== formData.confirmPassword) {
            newErrors.confirmPassword = 'Passwords do not match';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        // Clear error for this field when user starts typing
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: '' }));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!validateForm()) {
            return;
        }

        setIsLoading(true);
        setErrors({});

        try {
            const response = await api.register({
                name: formData.name.trim(),
                email: formData.email.trim(),
                phone: formData.phone,
                password: formData.password,
                role: selectedRole,
            });

            // Save authentication data
            login(response.access_token, response.user, response.role);

            // Redirect to appropriate dashboard
            router.push(response.role === 'vendor' ? '/vendor' : '/customer');
        } catch (err: any) {
            console.error('Registration error:', err);
            const errorMessage = err.response?.data?.detail || 'Failed to register. Please try again.';
            setErrors({ general: typeof errorMessage === 'string' ? errorMessage : JSON.stringify(errorMessage) });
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
                        Join TheLSC
                    </h1>
                    <p className="text-[hsl(var(--muted-foreground))] mt-2">
                        {selectedRole === 'vendor' ? 'Register your kitchen' : 'Create your account'}
                    </p>
                </div>

                <Card className=" !rounded-4xl border-white/55 bg-white/60 shadow-[0_25px_70px_rgba(0,0,0,0.14)] backdrop-blur-2xl ring-1 ring-white/40 dark:border-white/15 dark:bg-white/5 dark:ring-white/10">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <UserPlus className="w-5 h-5 text-[hsl(var(--primary))]" />
                            <span>Create Account</span>
                        </CardTitle>
                        <CardDescription className="text-[15px]">
                            Fill in your details to get started
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-2">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {/* Role Toggle */}
                            <div className="flex gap-2 p-1 bg-[hsl(var(--muted))] rounded-lg">
                                <button
                                    type="button"
                                    onClick={() => setSelectedRole('customer')}
                                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md font-medium text-sm transition-all ${selectedRole === 'customer'
                                        ? 'bg-white dark:bg-[hsl(var(--background))] text-[hsl(var(--foreground))] shadow-sm'
                                        : 'text-[hsl(var(--muted-foreground))]'
                                        }`}
                                >
                                    <UserPlus className="w-4 h-4" />
                                    Customer
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedRole('vendor')}
                                    className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md font-medium text-sm transition-all ${selectedRole === 'vendor'
                                        ? 'bg-white dark:bg-[hsl(var(--background))] text-[hsl(var(--foreground))] shadow-sm'
                                        : 'text-[hsl(var(--muted-foreground))]'
                                        }`}
                                >
                                    <ChefHat className="w-4 h-4" />
                                    Vendor
                                </button>
                            </div>

                            {/* General Error */}
                            {errors.general && (
                                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
                                    <p className="text-sm text-red-600 dark:text-red-400">{errors.general}</p>
                                </div>
                            )}

                            {/* Name Input */}
                            <Input
                                type="text"
                                name="name"
                                label="Full Name"
                                placeholder="Enter your full name"
                                value={formData.name}
                                onChange={handleChange}
                                error={errors.name}
                                required
                            />

                            {/* Email Input */}
                            <Input
                                type="email"
                                name="email"
                                label="Email Address"
                                placeholder="Enter your email"
                                value={formData.email}
                                onChange={handleChange}
                                error={errors.email}
                                required
                            />

                            {/* Phone Input */}
                            <Input
                                type="tel"
                                name="phone"
                                label="Phone Number"
                                placeholder="Enter 10-digit phone number"
                                value={formData.phone}
                                onChange={handleChange}
                                error={errors.phone}
                                maxLength={10}
                                required
                            />

                            {/* Password Input */}
                            <div className="relative">
                                <Input
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    label="Password"
                                    placeholder="Create a password (min. 6 characters)"
                                    value={formData.password}
                                    onChange={handleChange}
                                    error={errors.password}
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

                            {/* Confirm Password Input */}
                            <div className="relative">
                                <Input
                                    type={showConfirmPassword ? "text" : "password"}
                                    name="confirmPassword"
                                    label="Confirm Password"
                                    placeholder="Re-enter your password"
                                    value={formData.confirmPassword}
                                    onChange={handleChange}
                                    error={errors.confirmPassword}
                                    required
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

                            {/* Submit Button */}
                            <Button
                                type="submit"
                                className="w-full"
                                isLoading={isLoading}
                                disabled={isLoading}
                            >
                                Create Account
                            </Button>

                            {/* Login Link */}
                            <p className="text-sm text-center text-[hsl(var(--muted-foreground))]">
                                Already have an account?{' '}
                                <Link
                                    href={selectedRole === 'vendor' ? '/vendor/login' : '/login'}
                                    className="text-[hsl(var(--primary))] font-medium hover:underline"
                                >
                                    Login here
                                </Link>
                            </p>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
