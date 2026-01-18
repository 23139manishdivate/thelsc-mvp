'use client';

import React, { useState, useCallback } from 'react';
import { useSignIn } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { SimplePasswordInput } from './PasswordInput';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { getSecureAuthErrorMessage } from '@/lib/validation/password';

const GoogleIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" {...props}>
        <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
        />
        <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
        />
        <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            fill="#FBBC05"
        />
        <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
        />
    </svg>
);

interface SignInFormProps {
    /** Where to redirect after successful sign-in */
    redirectTo?: string;
    /** Role for role-based redirects (optional) */
    role?: 'customer' | 'vendor';
}

/**
 * Custom Sign-In Form using Clerk with Password Authentication
 * 
 * Flow:
 * 1. User enters email and password
 * 2. User clicks Sign In
 * 3. Session is created and user is redirected
 * 
 * OR
 * 
 * 1. User clicks "Continue with Google" (for existing users only)
 * 2. Google OAuth flow
 * 3. SSO callback validates user exists
 * 4. Session is created and user is redirected
 */
export function SignInForm({ redirectTo, role = 'customer' }: SignInFormProps) {
    const { isLoaded, signIn, setActive } = useSignIn();
    const router = useRouter();

    // Form state
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [showSignUpLink, setShowSignUpLink] = useState(false);

    const getRedirectUrl = useCallback(() => {
        if (redirectTo) return redirectTo;
        return role === 'vendor' ? '/vendor' : '/customer';
    }, [redirectTo, role]);

    // Handle Google OAuth Sign-In
    // Note: The SSO callback page will validate that the user exists
    const handleGoogleSignIn = () => {
        if (!isLoaded || !signIn) return;
        signIn.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl: '/sso-callback',
            redirectUrlComplete: getRedirectUrl(),
        });
    };

    // Handle Password Sign-In
    const handlePasswordSignIn = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();

        if (!isLoaded || !signIn) {
            setError('Authentication service is loading. Please wait.');
            return;
        }

        setIsLoading(true);
        setError('');
        setShowSignUpLink(false);

        try {
            // Validate email format
            const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
            if (!emailRegex.test(email)) {
                setError('Please enter a valid email address');
                setIsLoading(false);
                return;
            }

            if (!password) {
                setError('Please enter your password');
                setIsLoading(false);
                return;
            }

            // Attempt sign in with password
            const signInAttempt = await signIn.create({
                identifier: email,
                password: password,
            });

            if (signInAttempt.status === 'complete') {
                // Set the active session
                await setActive({ session: signInAttempt.createdSessionId });

                // Auto-subscribe vendor to push notifications (async, non-blocking)
                if (role === 'vendor') {
                    import('@/lib/push-notifications').then(({ autoSubscribeVendorToPush }) => {
                        autoSubscribeVendorToPush();
                    });
                }

                // Redirect via SSO callback for user sync
                router.push('/sso-callback');
            } else if (signInAttempt.status === 'needs_first_factor') {
                // This means we need additional verification
                // Check what factors are available
                const emailCodeFactor = signInAttempt.supportedFirstFactors?.find(
                    (factor) => factor.strategy === 'email_code'
                );

                if (emailCodeFactor) {
                    // User might not have a password set (legacy user)
                    // We'll handle this in the password set modal
                    setError('Please set up a password to continue. Click "Forgot password?" below.');
                } else {
                    setError('Additional verification required. Please contact support.');
                }
            } else if (signInAttempt.status === 'needs_second_factor') {
                // 2FA would be handled here in the future
                setError('Two-factor authentication is required. Please contact support.');
            } else {
                console.log('Unexpected sign-in status:', signInAttempt.status);
                setError('Sign-in incomplete. Please try again.');
            }
        } catch (err: unknown) {
            console.warn('Sign-in error:', err);

            const clerkError = err as { errors?: { code?: string; message?: string }[] };
            const errorCode = clerkError.errors?.[0]?.code;

            // Use secure error messages that don't leak information
            const secureMessage = getSecureAuthErrorMessage(errorCode);
            setError(secureMessage);

            // Show sign-up link only for "identifier not found" errors
            // But the error message should still be generic
            if (errorCode === 'form_identifier_not_found') {
                setShowSignUpLink(true);
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signIn, email, password, setActive, router, role]);

    // Show loading state while Clerk loads
    if (!isLoaded) {
        return (
            <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-[hsl(var(--primary))]" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Clerk CAPTCHA element - required for bot protection */}
            <div id="clerk-captcha" className="hidden" />

            {/* Google OAuth Button */}
            <Button
                type="button"
                variant="outline"
                onClick={handleGoogleSignIn}
                className="w-full bg-[#2C2C2C] border-none text-white hover:bg-[#3C3C3C] hover:text-white h-11 relative"
            >
                <GoogleIcon className="w-5 h-5 absolute left-4" />
                <span>Continue with Google</span>
            </Button>

            {/* Divider */}
            <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-white/10"></span>
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-[#121212] px-2 text-white/50">Or</span>
                </div>
            </div>

            {/* Password Sign-In Form */}
            <form onSubmit={handlePasswordSignIn} className="space-y-4">
                <div className="space-y-4">
                    {/* Email Input */}
                    <Input
                        type="email"
                        label="Email Address"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => {
                            setEmail(e.target.value);
                            setError('');
                            setShowSignUpLink(false);
                        }}
                        required
                        autoFocus
                        autoComplete="email"
                        className="bg-[#1C1C1C] border-none text-white placeholder:text-white/30 h-11 focus:ring-emerald-500/50 focus:bg-[#252525]"
                    />

                    {/* Password Input */}
                    <SimplePasswordInput
                        label="Password"
                        value={password}
                        onChange={(e) => {
                            setPassword(e.target.value);
                            setError('');
                        }}
                        required
                        autoComplete="current-password"
                        className="bg-[#1C1C1C] border-none text-white placeholder:text-white/30 h-11 focus:ring-emerald-500/50 focus:bg-[#252525]"
                    />

                    {/* Forgot Password Link */}
                    <div className="flex justify-end">
                        <Link
                            href="/forgot-password"
                            className="text-sm text-white/50 hover:text-emerald-400 transition-colors"
                        >
                            Forgot password?
                        </Link>
                    </div>

                    {/* Error message */}
                    {error && (
                        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                            <p className="text-sm text-red-400">{error}</p>
                            {showSignUpLink && (
                                <Link
                                    href="/register"
                                    className="text-sm text-emerald-400 hover:text-emerald-300 hover:underline mt-1 inline-block"
                                >
                                    Create an account →
                                </Link>
                            )}
                        </div>
                    )}
                </div>

                {/* Sign In Button */}
                <Button
                    type="submit"
                    className="w-full bg-emerald-500 text-white hover:bg-emerald-600 font-semibold h-11 disabled:bg-[#1C1C1C] disabled:text-white/20 disabled:cursor-not-allowed transition-all duration-300"
                    isLoading={isLoading}
                    disabled={isLoading || !email || !password}
                >
                    {isLoading ? 'Signing in...' : 'Sign In'}
                </Button>
            </form>
        </div>
    );
}
