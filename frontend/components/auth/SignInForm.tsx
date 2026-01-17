'use client';

import React, { useState, useCallback } from 'react';
import { useSignIn } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { OTPInput } from './OTPInput';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Mail, ArrowLeft, Loader2 } from 'lucide-react';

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

type SignInStep = 'email' | 'otp';

interface SignInFormProps {
    /** Where to redirect after successful sign-in */
    redirectTo?: string;
    /** Role for role-based redirects (optional) */
    role?: 'customer' | 'vendor';
}

/**
 * Custom Sign-In Form using Clerk's Email OTP Strategy
 * 
 * Flow:
 * 1. User enters email
 * 2. Clerk sends OTP to email
 * 3. User enters OTP
 * 4. Session is created and user is redirected
 */
export function SignInForm({ redirectTo, role = 'customer' }: SignInFormProps) {
    const { isLoaded, signIn, setActive } = useSignIn();
    const router = useRouter();

    // Form state
    const [step, setStep] = useState<SignInStep>('email');
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [showSignUpLink, setShowSignUpLink] = useState(false);

    // Note: Session duration is controlled by Clerk Dashboard settings:
    // - Session lifetime: 7 days (when "Keep me signed in" is checked in Clerk)
    // - Inactivity timeout: 24 hours
    // These are premium features available only in development instances.

    const getRedirectUrl = useCallback(() => {
        if (redirectTo) return redirectTo;
        return role === 'vendor' ? '/vendor' : '/customer';
    }, [redirectTo, role]);

    const handleGoogleSignIn = () => {
        if (!isLoaded || !signIn) return;
        signIn.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl: '/sso-callback',
            redirectUrlComplete: getRedirectUrl(),
        });
    };

    // Step 1: Send OTP to email
    const handleSendOTP = useCallback(async (e: React.FormEvent) => {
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

            // Start sign-in with email code
            const signInAttempt = await signIn.create({
                identifier: email,
            });

            // Find the email code strategy
            const emailCodeFactor = signInAttempt.supportedFirstFactors?.find(
                (factor) => factor.strategy === 'email_code'
            );

            if (!emailCodeFactor || !('emailAddressId' in emailCodeFactor)) {
                setError('Email verification is not available. Please contact support.');
                setIsLoading(false);
                return;
            }

            // Send the OTP
            await signIn.prepareFirstFactor({
                strategy: 'email_code',
                emailAddressId: (emailCodeFactor as { emailAddressId: string }).emailAddressId,
            });

            setStep('otp');
        } catch (err: unknown) {
            console.error('Error sending OTP:', err);

            const clerkError = err as { errors?: { code?: string; message?: string }[] };

            // Handle specific Clerk errors
            if (clerkError.errors?.[0]?.code === 'form_identifier_not_found') {
                setError('No account found with this email.');
                setShowSignUpLink(true);
            } else if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError('Failed to send verification code. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signIn, email]);

    // Step 2: Verify OTP
    const handleVerifyOTP = useCallback(async (code: string) => {
        if (!isLoaded || !signIn) return;

        setIsLoading(true);
        setError('');

        try {
            const signInAttempt = await signIn.attemptFirstFactor({
                strategy: 'email_code',
                code,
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

                // Get the user's role from metadata to redirect correctly
                // We need to delay slightly to ensure the session is fully active
                // and we can read the user data
                if (redirectTo) {
                    router.push(redirectTo);
                } else {
                    // If no explicit redirect, use the sso-callback page which will
                    // sync the user and redirect based on their role (customer/vendor)
                    router.push('/sso-callback');
                }
            } else {
                // Handle additional verification steps if needed
                console.log('Additional verification needed:', signInAttempt);
                setError('Additional verification required. Please contact support.');
            }
        } catch (err: unknown) {
            // These are expected user validation errors, not system errors
            // Use console.warn instead of console.error to reduce noise
            const clerkError = err as { errors?: { code?: string; message?: string }[] };
            if (clerkError.errors?.[0]?.code === 'form_code_incorrect') {
                setError('Incorrect code. Please try again.');
                setOtp(''); // Clear the OTP input
            } else if (clerkError.errors?.[0]?.code === 'verification_expired') {
                setError('Code expired. Please request a new one.');
                setStep('email');
                setOtp('');
            } else if (clerkError.errors?.[0]?.message) {
                console.warn('OTP verification failed:', clerkError.errors[0].message);
                setError(clerkError.errors[0].message);
            } else {
                console.error('Unexpected error verifying OTP:', err);
                setError('Verification failed. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signIn, setActive, router, redirectTo, role]);

    // Handle OTP input change
    const handleOTPChange = (value: string) => {
        setOtp(value);
        setError(''); // Clear error when typing
    };

    // Handle back button
    const handleBack = () => {
        setStep('email');
        setOtp('');
        setError('');
    };

    // Resend OTP
    const handleResendOTP = useCallback(async () => {
        if (!isLoaded || !signIn) return;

        setIsLoading(true);
        setError('');

        try {
            const emailCodeFactor = signIn.supportedFirstFactors?.find(
                (factor) => factor.strategy === 'email_code'
            );

            if (emailCodeFactor && 'emailAddressId' in emailCodeFactor) {
                await signIn.prepareFirstFactor({
                    strategy: 'email_code',
                    emailAddressId: (emailCodeFactor as { emailAddressId: string }).emailAddressId,
                });
            }
        } catch (err: unknown) {
            console.error('Error resending OTP:', err);
            const clerkError = err as { errors?: { message?: string }[] };
            if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError('Failed to resend code. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signIn]);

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

            {/* Email Step */}
            {step === 'email' && (
                <div className="space-y-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleGoogleSignIn}
                        className="w-full bg-[#2C2C2C] border-none text-white hover:bg-[#3C3C3C] hover:text-white h-11 relative"
                    >
                        <GoogleIcon className="w-5 h-5 absolute left-4" />
                        <span>Continue with Google</span>
                    </Button>

                    <div className="relative my-6">
                        <div className="absolute inset-0 flex items-center">
                            <span className="w-full border-t border-white/10"></span>
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                            <span className="bg-[#121212] px-2 text-white/50">Or</span>
                        </div>
                    </div>

                    <form onSubmit={handleSendOTP} className="space-y-4">
                        <div className="space-y-2">
                            <div className="flex items-center gap-2 text-sm text-white/60 mb-4">
                                <Mail className="w-4 h-4" />
                                <span>We&apos;ll send you a verification code</span>
                            </div>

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



                        <Button
                            type="submit"
                            className="w-full bg-emerald-500 text-white hover:bg-emerald-600 font-semibold h-11 disabled:bg-[#1C1C1C] disabled:text-white/20 disabled:cursor-not-allowed transition-all duration-300"
                            isLoading={isLoading}
                            disabled={isLoading || !email}
                        >
                            {isLoading ? 'Sending code...' : 'Continue'}
                        </Button>
                    </form>
                </div>
            )}

            {/* OTP Step */}
            {step === 'otp' && (
                <div className="space-y-6">
                    {/* Back button */}
                    <button
                        type="button"
                        onClick={handleBack}
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Back to email</span>
                    </button>

                    {/* Email confirmation */}
                    <div className="text-center space-y-1">
                        <p className="text-sm text-muted-foreground">
                            Enter the code sent to
                        </p>
                        <p className="font-medium text-foreground">{email}</p>
                    </div>

                    {/* OTP Input */}
                    <OTPInput
                        value={otp}
                        onChange={handleOTPChange}
                        onComplete={handleVerifyOTP}
                        error={error}
                        disabled={isLoading}
                        autoFocus
                    />

                    {/* Resend OTP */}
                    <div className="text-center">
                        <button
                            type="button"
                            onClick={handleResendOTP}
                            disabled={isLoading}
                            className="text-sm text-emerald-400 hover:text-emerald-300 hover:underline disabled:opacity-50 disabled:no-underline"
                        >
                            Didn&apos;t receive the code? Resend
                        </button>
                    </div>

                    {/* Verify button (optional, OTP auto-submits on complete) */}
                    <Button
                        type="button"
                        onClick={() => handleVerifyOTP(otp)}
                        className="w-full bg-white text-black hover:bg-white/90 font-semibold h-11"
                        isLoading={isLoading}
                        disabled={isLoading || otp.length !== 6}
                    >
                        {isLoading ? 'Verifying...' : 'Verify Code'}
                    </Button>
                </div>
            )}
        </div>
    );
}
