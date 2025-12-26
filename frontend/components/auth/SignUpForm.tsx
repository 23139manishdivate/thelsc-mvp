'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { useSignUp } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { OTPInput } from './OTPInput';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Mail, ArrowLeft, Loader2, User, Store, Check, Info, Phone } from 'lucide-react';
import { cn } from '@/lib/utils';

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

type SignUpStep = 'role' | 'details' | 'otp';
type UserRole = 'customer' | 'vendor';

interface SignUpFormProps {
    /** Pre-selected role (skips role selection step) */
    defaultRole?: UserRole;
    /** Where to redirect after successful sign-up */
    redirectTo?: string;
}

interface RoleOption {
    id: UserRole;
    title: string;
    description: string;
    icon: React.ReactNode;
}

const roleOptions: RoleOption[] = [
    {
        id: 'customer',
        title: 'Customer',
        description: 'Order delicious home-cooked meals from local vendors',
        icon: <User className="w-6 h-6" />,
    },
    {
        id: 'vendor',
        title: 'Vendor',
        description: 'Share your culinary skills and grow your tiffin business',
        icon: <Store className="w-6 h-6" />,
    },
];

/**
 * Custom Sign-Up Form using Clerk's Email OTP Strategy
 * 
 * Flow:
 * 1. User selects role (customer or vendor)
 * 2. User enters first name, last name, email, and phone number (mandatory)
 * 3. Clerk sends OTP to email
 * 4. User enters OTP
 * 5. Account is created with role and phone metadata
 */
export function SignUpForm({ defaultRole, redirectTo }: SignUpFormProps) {
    const { isLoaded, signUp, setActive } = useSignUp();
    const router = useRouter();

    // Form state
    const [step, setStep] = useState<SignUpStep>(defaultRole ? 'details' : 'role');
    const [selectedRole, setSelectedRole] = useState<UserRole | null>(defaultRole || null);
    const [email, setEmail] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});

    // Note: Session duration is controlled by Clerk Dashboard settings:
    // - Session lifetime: 7 days (when "Keep me signed in" is checked in Clerk)
    // - Inactivity timeout: 24 hours
    // These are premium features available only in development instances.

    // Get redirect URL based on role
    const getRedirectUrl = useCallback(() => {
        if (redirectTo) return redirectTo;
        return selectedRole === 'vendor' ? '/vendor' : '/customer';
    }, [redirectTo, selectedRole]);

    // Validate phone number (10 digits for Indian numbers)
    const validatePhone = (phoneNumber: string): boolean => {
        const cleaned = phoneNumber.replace(/\D/g, '');
        return cleaned.length === 10;
    };

    const checkPhoneExists = async (phoneNumber: string): Promise<boolean> => {
        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';
            const response = await fetch(`${apiUrl}/users/check-phone/${phoneNumber}`);
            if (response.ok) {
                const data = await response.json();
                return data.exists;
            }
            return false;
        } catch (err) {
            console.error('Error checking phone:', err);
            return false; // On error, let Clerk/backend handle validation
        }
    };

    const handleGoogleSignUp = () => {
        if (!isLoaded || !signUp) return;
        // Pass the selected role in metadata, though if they sign up with Google, 
        // they might skip phone verification enforced by our form.
        // For now, we allow it.
        signUp.authenticateWithRedirect({
            strategy: 'oauth_google',
            redirectUrl: '/sso-callback',
            redirectUrlComplete: getRedirectUrl(),
            unsafeMetadata: {
                role: selectedRole
            }
        });
    };

    // Step 1: Select role
    const handleSelectRole = (role: UserRole) => {
        setSelectedRole(role);
        setStep('details');
        setError('');
        setFieldErrors({});
    };

    // Step 2: Create account and send OTP
    const handleSendOTP = useCallback(async (e: React.FormEvent) => {
        e.preventDefault();

        if (!isLoaded || !signUp) {
            setError('Authentication service is loading. Please wait.');
            return;
        }

        if (!selectedRole) {
            setError('Please select a role first');
            setStep('role');
            return;
        }

        // Validate inputs
        const errors: { [key: string]: string } = {};

        if (!firstName.trim()) {
            errors.firstName = 'Please enter your first name';
        }

        if (!lastName.trim()) {
            errors.lastName = 'Please enter your last name';
        }

        const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
        if (!emailRegex.test(email)) {
            errors.email = 'Please enter a valid email address';
        }

        // Phone is mandatory
        if (!phone) {
            errors.phone = 'Phone number is required';
        } else if (!validatePhone(phone)) {
            errors.phone = 'Please enter a valid 10-digit phone number';
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        setIsLoading(true);
        setError('');
        setFieldErrors({});

        try {
            // Check if phone number is already registered
            const cleanedPhone = phone.replace(/\D/g, '');
            const phoneExists = await checkPhoneExists(cleanedPhone);

            if (phoneExists) {
                setFieldErrors({ phone: 'This phone number is already registered' });
                setIsLoading(false);
                return;
            }

            // Create sign-up attempt with all required fields
            // Clerk expects firstName and lastName as separate parameters
            await signUp.create({
                emailAddress: email,
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                unsafeMetadata: {
                    role: selectedRole,
                    phone: cleanedPhone,
                },
            });

            // Send OTP for email verification
            await signUp.prepareEmailAddressVerification({
                strategy: 'email_code',
            });

            setStep('otp');
        } catch (err: unknown) {
            console.error('Error creating account:', err);

            const clerkError = err as { errors?: { code?: string; message?: string; meta?: { paramName?: string } }[] };

            // Handle specific Clerk errors
            if (clerkError.errors?.[0]?.code === 'form_identifier_exists') {
                setError('An account with this email already exists. Please sign in instead.');
            } else if (clerkError.errors?.[0]?.code === 'form_param_format_invalid') {
                // Handle format errors for specific fields
                const paramName = clerkError.errors[0]?.meta?.paramName;
                if (paramName === 'first_name') {
                    setFieldErrors({ firstName: 'Please enter a valid first name' });
                } else if (paramName === 'last_name') {
                    setFieldErrors({ lastName: 'Please enter a valid last name' });
                } else {
                    setError(clerkError.errors[0].message || 'Invalid format. Please check your inputs.');
                }
            } else if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError('Failed to create account. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signUp, email, firstName, lastName, phone, selectedRole]);

    // Step 3: Verify OTP and complete sign-up
    const handleVerifyOTP = useCallback(async (code: string) => {
        if (!isLoaded || !signUp) return;

        setIsLoading(true);
        setError('');

        try {
            const signUpAttempt = await signUp.attemptEmailAddressVerification({
                code,
            });

            console.log('Sign-up status:', signUpAttempt.status);
            console.log('Sign-up object:', signUpAttempt);

            if (signUpAttempt.status === 'complete') {
                // Set the active session
                await setActive({ session: signUpAttempt.createdSessionId });

                // Redirect to sso-callback which will sync user and redirect to correct dashboard
                router.push('/sso-callback');
            } else if (signUpAttempt.status === 'missing_requirements') {
                // Check what's missing
                const missingFields = signUpAttempt.requiredFields || [];
                console.log('Missing fields:', missingFields);
                console.log('Unverified fields:', signUpAttempt.unverifiedFields);

                // If there are unmet requirements, try to complete them
                // For now, let's check if it's just about setting the active session
                if (signUpAttempt.createdSessionId) {
                    await setActive({ session: signUpAttempt.createdSessionId });
                    router.push('/sso-callback');
                } else {
                    // Show a more helpful error with missing fields
                    const fieldsStr = missingFields.join(', ');
                    setError(`Please complete your profile. Missing: ${fieldsStr || 'additional verification'}`);
                }
            } else {
                // Handle other statuses
                console.log('Unexpected sign-up status:', signUpAttempt.status);
                setError(`Sign-up incomplete. Status: ${signUpAttempt.status}`);
            }
        } catch (err: unknown) {
            console.error('Error verifying OTP:', err);

            const clerkError = err as { errors?: { code?: string; message?: string }[] };

            if (clerkError.errors?.[0]?.code === 'form_code_incorrect') {
                setError('Incorrect code. Please try again.');
                setOtp('');
            } else if (clerkError.errors?.[0]?.code === 'verification_expired') {
                setError('Code expired. Please request a new one.');
                setOtp('');
            } else if (clerkError.errors?.[0]?.code === 'verification_already_verified') {
                // The email is already verified, try to complete sign-up
                setError('Email already verified. Click Create Account to continue.');
            } else if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError('Verification failed. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signUp, setActive, router, getRedirectUrl]);

    // Handle OTP input change
    const handleOTPChange = (value: string) => {
        setOtp(value);
        setError('');
    };

    // Handle back navigation
    const handleBack = () => {
        if (step === 'otp') {
            setStep('details');
            setOtp('');
        } else if (step === 'details' && !defaultRole) {
            setStep('role');
        }
        setError('');
        setFieldErrors({});
    };

    // Resend OTP
    const handleResendOTP = useCallback(async () => {
        if (!isLoaded || !signUp) return;

        setIsLoading(true);
        setError('');

        try {
            await signUp.prepareEmailAddressVerification({
                strategy: 'email_code',
            });
            // Show a brief success message
            setError(''); // Clear any previous errors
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
    }, [isLoaded, signUp]);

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

            {/* Role Selection Step */}
            {step === 'role' && (
                <div className="space-y-4">
                    <div className="text-center space-y-1 mb-6">
                        <p className="text-sm text-muted-foreground">
                            Choose how you want to use TheLSC
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                        {roleOptions.map((option) => (
                            <button
                                key={option.id}
                                type="button"
                                onClick={() => handleSelectRole(option.id)}
                                className={cn(
                                    'relative p-4 rounded-xl border-2 text-left transition-all duration-200',
                                    'hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/5',
                                    'focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:ring-offset-[#121212]',
                                    selectedRole === option.id
                                        ? 'border-emerald-500 bg-emerald-500/10'
                                        : 'border-white/10 bg-white/5 hover:border-emerald-500/50 hover:bg-white/10'
                                )}
                            >
                                <div className="flex items-start gap-4">
                                    <div className={cn(
                                        'p-2 rounded-lg',
                                        selectedRole === option.id
                                            ? 'bg-emerald-500 text-white'
                                            : 'bg-white/10 text-white/50'
                                    )}>
                                        {option.icon}
                                    </div>
                                    <div className="flex-1 text-left">
                                        <h3 className="font-semibold text-white">{option.title}</h3>
                                        <p className="text-sm text-white/50 mt-1">{option.description}</p>
                                    </div>
                                    {selectedRole === option.id && (
                                        <div className="absolute top-4 right-4">
                                            <Check className="w-5 h-5 text-emerald-500" />
                                        </div>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Details Step (First Name, Last Name, Email, Phone) */}
            {step === 'details' && (
                <div className="space-y-4">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={handleGoogleSignUp}
                        className="w-full bg-[#2C2C2C] border-none text-white hover:bg-[#3C3C3C] hover:text-white h-11 relative mb-4"
                    >
                        <GoogleIcon className="w-5 h-5 absolute left-4" />
                        <span>Sign up with Google</span>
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
                        {/* Back button (if role wasn't pre-selected) */}
                        {!defaultRole && (
                            <button
                                type="button"
                                onClick={handleBack}
                                className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                <span>Change role</span>
                            </button>
                        )}

                        {/* Role indicator */}
                        <div className="flex items-center gap-2 p-3 rounded-lg bg-white/5 border border-white/5">
                            {selectedRole === 'vendor' ? (
                                <Store className="w-4 h-4 text-emerald-500" />
                            ) : (
                                <User className="w-4 h-4 text-emerald-500" />
                            )}
                            <span className="text-sm font-medium text-white/80">
                                Signing up as {selectedRole === 'vendor' ? 'Vendor' : 'Customer'}
                            </span>
                        </div>

                        <div className="space-y-4">
                            {/* First Name and Last Name in a row */}
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    type="text"
                                    label="First Name"
                                    placeholder="John"
                                    value={firstName}
                                    onChange={(e) => {
                                        setFirstName(e.target.value);
                                        setFieldErrors({ ...fieldErrors, firstName: '' });
                                    }}
                                    error={fieldErrors.firstName}
                                    required
                                    className="bg-[#1C1C1C] border-none text-white placeholder:text-white/30 h-11 focus:ring-emerald-500/50 focus:bg-[#252525]"
                                />

                                <Input
                                    type="text"
                                    label="Last Name"
                                    placeholder="Doe"
                                    value={lastName}
                                    onChange={(e) => {
                                        setLastName(e.target.value);
                                        setFieldErrors({ ...fieldErrors, lastName: '' });
                                    }}
                                    error={fieldErrors.lastName}
                                    required
                                    autoComplete="family-name"
                                    className="bg-[#1C1C1C] border-none text-white placeholder:text-white/30 h-11 focus:ring-emerald-500/50 focus:bg-[#252525]"
                                />
                            </div>

                            <Input
                                type="email"
                                label="Email Address"
                                placeholder="you@example.com"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    setFieldErrors({ ...fieldErrors, email: '' });
                                }}
                                error={fieldErrors.email}
                                required
                                autoComplete="email"
                                className="bg-[#1C1C1C] border-none text-white placeholder:text-white/30 h-11 focus:ring-emerald-500/50 focus:bg-[#252525]"
                            />

                            <Input
                                type="tel"
                                label="Mobile Number"
                                placeholder="9876543210"
                                value={phone}
                                onChange={(e) => {
                                    // Only allow digits
                                    const value = e.target.value.replace(/\D/g, '').slice(0, 10);
                                    setPhone(value);
                                    setFieldErrors({ ...fieldErrors, phone: '' });
                                }}
                                error={fieldErrors.phone}
                                required
                                autoComplete="tel"
                                helperText="10-digit mobile number (required)"
                                className="bg-[#1C1C1C] border-none text-white placeholder:text-white/30 h-11 focus:ring-emerald-500/50 focus:bg-[#252525]"
                            />
                        </div>

                        {/* Error display */}
                        {error && (
                            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20">
                                <p className="text-sm text-red-500">{error}</p>
                            </div>
                        )}

                        <div className="flex items-center gap-2 text-xs text-white/50">
                            <Mail className="w-3.5 h-3.5" />
                            <span>We&apos;ll send a verification code to your email</span>
                        </div>


                        <Button
                            type="submit"
                            className="w-full bg-emerald-500 text-white hover:bg-emerald-600 font-semibold h-11 disabled:bg-[#1C1C1C] disabled:text-white/20 disabled:cursor-not-allowed transition-all duration-300"
                            isLoading={isLoading}
                            disabled={isLoading || !email || !firstName || !lastName || !phone}
                        >
                            {isLoading ? 'Creating account...' : 'Continue'}
                        </Button>
                    </form>
                </div>
            )}

            {/* OTP Verification Step */}
            {step === 'otp' && (
                <div className="space-y-6">
                    {/* Back button */}
                    <button
                        type="button"
                        onClick={handleBack}
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Back</span>
                    </button>

                    {/* Email confirmation */}
                    <div className="text-center space-y-1">
                        <p className="text-sm text-muted-foreground">
                            Enter the 6-digit code sent to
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

                    {/* Helper text */}
                    <p className="text-center text-xs text-muted-foreground">
                        Enter the 6-digit code sent to your email
                    </p>

                    {/* Resend OTP */}
                    <div className="text-center">
                        <button
                            type="button"
                            onClick={handleResendOTP}
                            disabled={isLoading}
                            className="text-sm text-[hsl(var(--primary))] hover:underline disabled:opacity-50 disabled:no-underline"
                        >
                            Didn&apos;t receive the code? Resend
                        </button>
                    </div>

                    {/* Verify button */}
                    <Button
                        type="button"
                        onClick={() => handleVerifyOTP(otp)}
                        className="w-full"
                        isLoading={isLoading}
                        disabled={isLoading || otp.length !== 6}
                    >
                        {isLoading ? 'Creating account...' : 'Create Account'}
                    </Button>
                </div>
            )}
        </div>
    );
}
