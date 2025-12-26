'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { LogOut, User, ChefHat, UtensilsCrossed, Receipt, ClipboardList, Loader2 } from 'lucide-react';
import Button from './ui/button';
import LanguageSwitcher from './LanguageSwitcher';
import { NotificationBell } from './NotificationBell';
import { MobileNav, MobileNavTrigger } from './MobileNav';
import { useTranslations } from 'next-intl';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const t = useTranslations();
    const { isAuthenticated, role, user, logout } = useAuth();
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    const handleLogout = async () => {
        setMobileNavOpen(false);
        setIsLoggingOut(true); // Show smooth logout overlay
        // await the async logout - this clears Clerk session and redirects to '/'
        await logout();
        // No need for window.location.href - Clerk's signOut handles the redirect
    };

    // Show a smooth fullscreen overlay during logout to prevent flicker
    if (isLoggingOut) {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-[hsl(var(--background))]">
                <div className="text-center">
                    <Loader2 className="w-10 h-10 animate-spin text-[hsl(var(--primary))] mx-auto mb-4" />
                    <p className="text-lg font-medium text-[hsl(var(--foreground))]">Signing out...</p>
                    <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1">Please wait</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[hsl(var(--background))]">
            {/* Header/Navigation */}
            <header className="border-b border-[hsl(var(--border))] bg-white/80 dark:bg-[hsl(var(--muted))]/80 backdrop-blur-sm sticky top-0 z-40">
                <div className="container mx-auto px-4">
                    <div className="flex items-center justify-between h-16">
                        {/* Logo */}
                        <Link href="/" className="flex items-center gap-2 font-[var(--font-display)] font-bold text-lg sm:text-xl text-[hsl(var(--primary))]">
                            <UtensilsCrossed className="w-5 h-5 sm:w-6 sm:h-6" />
                            <span className="truncate">TheLSC</span>
                        </Link>

                        {/* Desktop Navigation - Hidden on mobile */}
                        <nav className="hidden lg:flex items-center gap-3">
                            <LanguageSwitcher />

                            {isAuthenticated ? (
                                <>
                                    <NotificationBell />
                                    <div className="flex items-center gap-2 px-3 py-1.5 bg-[hsl(var(--muted))] rounded-md">
                                        {role === 'vendor' ? (
                                            <ChefHat className="w-4 h-4 text-[hsl(var(--primary))]" />
                                        ) : (
                                            <User className="w-4 h-4 text-[hsl(var(--primary))]" />
                                        )}
                                        <span className="text-sm font-medium text-[hsl(var(--foreground))]">
                                            {user?.name || user?.email}
                                        </span>
                                    </div>

                                    <Link href={role === 'vendor' ? '/vendor' : '/customer'}>
                                        <Button variant="outline" size="sm">
                                            {t('navigation.dashboard')}
                                        </Button>
                                    </Link>

                                    {role === 'customer' && (
                                        <>
                                            <Link href="/customer/orders">
                                                <Button variant="outline" size="sm">
                                                    <ClipboardList className="w-4 h-4 mr-1" />
                                                    {t('navigation.orders')}
                                                </Button>
                                            </Link>
                                            <Link href="/customer/billing">
                                                <Button variant="outline" size="sm">
                                                    <Receipt className="w-4 h-4 mr-1" />
                                                    {t('navigation.billing')}
                                                </Button>
                                            </Link>
                                        </>
                                    )}

                                    <Link href="/profile">
                                        <Button variant="outline" size="sm">
                                            <User className="w-4 h-4 mr-1" />
                                            {t('navigation.profile')}
                                        </Button>
                                    </Link>

                                    <Button variant="ghost" size="sm" onClick={handleLogout}>
                                        <LogOut className="w-4 h-4 mr-1" />
                                        {t('navigation.logout')}
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Link href="/login">
                                        <Button variant="outline" size="sm">
                                            {t('navigation.login')}
                                        </Button>
                                    </Link>
                                    <Link href="/register?role=vendor">
                                        <Button size="sm">
                                            {t('home.hero.registerAsVendor')}
                                        </Button>
                                    </Link>
                                </>
                            )}
                        </nav>

                        {/* Mobile Navigation - Visible only on mobile */}
                        <div className="flex lg:hidden items-center gap-2">
                            {isAuthenticated && <NotificationBell />}
                            <MobileNavTrigger onClick={() => setMobileNavOpen(true)} />
                        </div>
                    </div>
                </div>
            </header>

            {/* Mobile Navigation Drawer */}
            <MobileNav isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)}>
                <div className="flex flex-col gap-4">
                    {/* Language Switcher */}
                    <div className="pb-4 border-b border-[hsl(var(--border))]">
                        <LanguageSwitcher />
                    </div>

                    {isAuthenticated ? (
                        <>
                            {/* User Info */}
                            <div className="flex items-center gap-3 p-3 bg-[hsl(var(--muted))] rounded-lg">
                                {role === 'vendor' ? (
                                    <ChefHat className="w-5 h-5 text-[hsl(var(--primary))]" />
                                ) : (
                                    <User className="w-5 h-5 text-[hsl(var(--primary))]" />
                                )}
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-[hsl(var(--foreground))] truncate">
                                        {user?.name || user?.email}
                                    </p>
                                    <p className="text-xs text-[hsl(var(--muted-foreground))] capitalize">
                                        {role}
                                    </p>
                                </div>
                            </div>

                            {/* Navigation Links */}
                            <nav className="flex flex-col gap-2">
                                <Link href={role === 'vendor' ? '/vendor' : '/customer'} onClick={() => setMobileNavOpen(false)}>
                                    <Button variant="outline" className="w-full justify-start">
                                        <ChefHat className="w-4 h-4 mr-2" />
                                        {t('navigation.dashboard')}
                                    </Button>
                                </Link>

                                {role === 'customer' && (
                                    <>
                                        <Link href="/customer/orders" onClick={() => setMobileNavOpen(false)}>
                                            <Button variant="outline" className="w-full justify-start">
                                                <ClipboardList className="w-4 h-4 mr-2" />
                                                {t('navigation.orders')}
                                            </Button>
                                        </Link>
                                        <Link href="/customer/billing" onClick={() => setMobileNavOpen(false)}>
                                            <Button variant="outline" className="w-full justify-start">
                                                <Receipt className="w-4 h-4 mr-2" />
                                                {t('navigation.billing')}
                                            </Button>
                                        </Link>
                                    </>
                                )}

                                <Link href="/profile" onClick={() => setMobileNavOpen(false)}>
                                    <Button variant="outline" className="w-full justify-start">
                                        <User className="w-4 h-4 mr-2" />
                                        {t('navigation.profile')}
                                    </Button>
                                </Link>

                                <Button variant="ghost" className="w-full justify-start" onClick={handleLogout}>
                                    <LogOut className="w-4 h-4 mr-2" />
                                    {t('navigation.logout')}
                                </Button>
                            </nav>
                        </>
                    ) : (
                        <nav className="flex flex-col gap-2">
                            <Link href="/login" onClick={() => setMobileNavOpen(false)}>
                                <Button variant="outline" className="w-full">
                                    {t('navigation.login')}
                                </Button>
                            </Link>
                            <Link href="/register?role=vendor" onClick={() => setMobileNavOpen(false)}>
                                <Button className="w-full">
                                    {t('home.hero.registerAsVendor')}
                                </Button>
                            </Link>
                        </nav>
                    )}
                </div>
            </MobileNav>

            {/* Main Content */}
            <main className="container mx-auto px-4 py-6 sm:py-8">
                {children}
            </main>

            {/* Footer */}
            <footer className="border-t border-[hsl(var(--border))] mt-12 py-6">
                <div className="container mx-auto px-4 text-center text-sm text-[hsl(var(--muted-foreground))]">
                    <p>© 2025 TheLSC. Connecting you with local tiffin vendors.</p>
                </div>
            </footer>
        </div>
    );
};

export default Layout;
