'use client';

import React, { useState, useCallback } from 'react';
import { useSignUp } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { OTPInput } from './OTPInput';
import { PasswordInput } from './PasswordInput';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import { Mail, ArrowLeft, Loader2, User, Store, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { validatePassword, getSecureAuthErrorMessage } from '@/lib/validation/password';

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
 * Custom Sign-Up Form using Clerk with Password + Email OTP Verification
 * 
 * Flow:
 * 1. User selects role (customer or vendor)
 * 2. User enters first name, last name, email, PASSWORD, and phone number (mandatory)
 * 3. Clerk sends OTP to email for verification
 * 4. User enters OTP
 * 5. Account is created with password, role, and phone metadata
 * 
 * Note: Google OAuth is NOT available on sign-up to ensure phone number collection.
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
    const [password, setPassword] = useState('');
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<{ [key: string]: string }>({});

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

    // Check if phone already exists in backend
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

    // Step 1: Select role
    const handleSelectRole = (role: UserRole) => {
        setSelectedRole(role);
        setStep('details');
        setError('');
        setFieldErrors({});
    };

    // Step 2: Create account with password and send OTP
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

        // Password validation with our custom validator
        const passwordValidation = validatePassword(password);
        if (!passwordValidation.isValid) {
            errors.password = passwordValidation.errors[0] || 'Please enter a valid password';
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

            // Create sign-up attempt with password
            await signUp.create({
                emailAddress: email,
                password: password,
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
            const errorCode = clerkError.errors?.[0]?.code;

            // Handle specific Clerk errors
            if (errorCode === 'form_identifier_exists') {
                setError('An account with this email already exists. Please sign in instead.');
            } else if (errorCode === 'form_password_pwned') {
                setFieldErrors({ password: 'This password has been compromised in a data breach. Please choose a different one.' });
            } else if (errorCode === 'form_password_validation_failed' || errorCode === 'form_password_size_in_bytes_exceeded') {
                setFieldErrors({ password: 'Password does not meet requirements. Please check the requirements below.' });
            } else if (errorCode === 'form_param_format_invalid') {
                // Handle format errors for specific fields
                const paramName = clerkError.errors?.[0]?.meta?.paramName;
                if (paramName === 'first_name') {
                    setFieldErrors({ firstName: 'Please enter a valid first name' });
                } else if (paramName === 'last_name') {
                    setFieldErrors({ lastName: 'Please enter a valid last name' });
                } else if (paramName === 'password') {
                    setFieldErrors({ password: 'Please enter a valid password' });
                } else {
                    setError(clerkError.errors?.[0]?.message || 'Invalid format. Please check your inputs.');
                }
            } else if (clerkError.errors?.[0]?.message) {
                setError(clerkError.errors[0].message);
            } else {
                setError('Failed to create account. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signUp, email, firstName, lastName, password, phone, selectedRole]);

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

            if (signUpAttempt.status === 'complete') {
                // Set the active session
                await setActive({ session: signUpAttempt.createdSessionId });

                // Redirect to sso-callback which will sync user and redirect to correct dashboard
                router.push('/sso-callback');
            } else if (signUpAttempt.status === 'missing_requirements') {
                // Check what's missing
                const missingFields = signUpAttempt.requiredFields || [];
                console.log('Missing fields:', missingFields);

                // If there are unmet requirements, try to complete them
                if (signUpAttempt.createdSessionId) {
                    await setActive({ session: signUpAttempt.createdSessionId });
                    router.push('/sso-callback');
                } else {
                    // Show a more helpful error with missing fields
                    const fieldsStr = missingFields.join(', ');
                    setError(`Please complete your profile. Missing: ${fieldsStr || 'additional verification'}`);
                }
            } else {
                console.log('Unexpected sign-up status:', signUpAttempt.status);
                setError(`Sign-up incomplete. Status: ${signUpAttempt.status}`);
            }
        } catch (err: unknown) {
            console.error('Error verifying OTP:', err);

            const clerkError = err as { errors?: { code?: string; message?: string }[] };
            const errorCode = clerkError.errors?.[0]?.code;

            setError(getSecureAuthErrorMessage(errorCode));

            if (errorCode === 'form_code_incorrect' || errorCode === 'verification_expired') {
                setOtp('');
            }
        } finally {
            setIsLoading(false);
        }
    }, [isLoaded, signUp, setActive, router]);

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

            {/* Details Step (First Name, Last Name, Email, Password, Phone) */}
            {step === 'details' && (
                <div className="space-y-4">
                    {/* NOTE: Google OAuth is intentionally NOT shown here */}
                    {/* This ensures users must provide phone number during sign-up */}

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
                                    autoComplete="given-name"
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

                            {/* Password field with strength indicator */}
                            <PasswordInput
                                label="Password"
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    setFieldErrors({ ...fieldErrors, password: '' });
                                }}
                                error={fieldErrors.password}
                                showStrengthIndicator
                                required
                                autoComplete="new-password"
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
                            disabled={isLoading || !email || !firstName || !lastName || !password || !phone}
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
