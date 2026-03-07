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
import Modal from './ui/modal';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const t = useTranslations();
    const { isAuthenticated, role, user, logout } = useAuth();
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

    const handleLogout = () => {
        setMobileNavOpen(false);
        setShowLogoutConfirm(true);
    };

    const onLogoutConfirm = async () => {
        setShowLogoutConfirm(false);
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
        <div className="min-h-screen bg-black bg-[linear-gradient(to_top,#1c1c1c,#000000)] flex flex-col">
            {/* Header/Navigation */}
            <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-black/50 backdrop-blur-xl border-b border-[hsl(var(--border))]/40 transition-all duration-200">
                <div className="container mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-20">
                        {/* Logo */}
                        <Link href="/" className="flex items-center gap-2.5 group">
                            <div className="p-2 rounded-xl bg-[hsl(var(--primary))]/10 group-hover:bg-[hsl(var(--primary))]/20 transition-colors">
                                <UtensilsCrossed className="w-5 h-5 text-[hsl(var(--primary))]" />
                            </div>
                            <span className="font-(--font-display) text-xl tracking-tight text-[hsl(var(--primary))]">TheLSC</span>
                        </Link>

                        {/* Desktop Navigation */}
                        <nav className="hidden lg:flex items-center gap-6">
                            <LanguageSwitcher />

                            {isAuthenticated ? (
                                <>
                                    <div className="h-6 w-px bg-[hsl(var(--border))]" /> {/* Divider */}

                                    <Link href={role === 'vendor' ? '/vendor' : '/customer'}>
                                        <Button variant="ghost" className="text-sm font-medium text-[hsl(var(--foreground))] hover:text-[hsl(var(--primary))] hover:bg-transparent transition-colors">
                                            {t('navigation.dashboard')}
                                        </Button>
                                    </Link>

                                    {role === 'customer' && (
                                        <>
                                            <Link href="/customer/orders">
                                                <Button variant="ghost" className="text-sm font-medium text-[hsl(var(--foreground))] hover:text-[hsl(var(--primary))] hover:bg-transparent transition-colors">
                                                    {t('navigation.orders')}
                                                </Button>
                                            </Link>
                                            <Link href="/customer/billing">
                                                <Button variant="ghost" className="text-sm font-medium text-[hsl(var(--foreground))] hover:text-[hsl(var(--primary))] hover:bg-transparent transition-colors">
                                                    {t('navigation.billing')}
                                                </Button>
                                            </Link>
                                        </>
                                    )}

                                    <div className="flex items-center gap-4 pl-2">
                                        <NotificationBell />

                                        <div className="flex items-center gap-3 pl-2 border-l border-[hsl(var(--border))]">
                                            <Link href="/profile" className='group'>
                                                <div className="flex items-center gap-3 py-1.5 px-3 rounded-full hover:bg-[hsl(var(--muted))]/50 transition-all duration-200 border border-transparent hover:border-[hsl(var(--border))] cursor-pointer">
                                                    <div className="flex items-center justify-center w-9 h-9 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                                        {role === 'vendor' ? <ChefHat className="w-4 h-4" /> : <User className="w-4 h-4" />}
                                                    </div>
                                                    <div className="flex flex-col items-start xl:flex">
                                                        <span className="text-sm font-semibold text-[hsl(var(--foreground))] leading-none mb-1">
                                                            {user?.name || 'User'}
                                                        </span>
                                                        <span className="text-xs text-[hsl(var(--muted-foreground))] font-medium capitalize leading-none">
                                                            {role}
                                                        </span>
                                                    </div>
                                                </div>
                                            </Link>

                                            <Button variant="ghost" size="icon-sm" onClick={handleLogout} className="text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-full w-9 h-9">
                                                <LogOut className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="h-6 w-px bg-[hsl(var(--border))]" />
                                    <Link href="/login">
                                        <Button variant="ghost" className="font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
                                            {t('navigation.login')}
                                        </Button>
                                    </Link>
                                    <Link href="/register">
                                        <Button className="rounded-full px-6 font-semibold shadow-md shadow-[hsl(var(--primary))]/20 hover:shadow-lg hover:shadow-[hsl(var(--primary))]/30 transition-all">
                                            Get Started
                                        </Button>
                                    </Link>
                                </>
                            )}
                        </nav>

                        {/* Mobile Actions */}
                        <div className="flex lg:hidden items-center gap-3">
                            {isAuthenticated && <NotificationBell />}
                            <MobileNavTrigger onClick={() => setMobileNavOpen(true)} isOpen={mobileNavOpen} />
                        </div>
                    </div>
                </div>
            </header>

            {/* Mobile Navigation Drawer */}
            <MobileNav isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)}>
                <div className="flex flex-col h-full">
                    {/* User Info */}
                    {isAuthenticated && (
                        <div className="mb-8">
                            <div className="flex items-center gap-4 p-4 rounded-2xl bg-[hsl(var(--muted))]/50 border border-[hsl(var(--border))]">
                                <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))]">
                                    {role === 'vendor' ? (
                                        <ChefHat className="w-6 h-6" />
                                    ) : (
                                        <User className="w-6 h-6" />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-[hsl(var(--foreground))] text-lg truncate">
                                        {user?.name || user?.email}
                                    </p>
                                    <p className="text-sm text-[hsl(var(--muted-foreground))] capitalize">
                                        {role} account
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Navigation Links */}
                    <nav className="flex flex-col gap-2 flex-1">
                        {isAuthenticated ? (
                            <>
                                <Link href={role === 'vendor' ? '/vendor' : '/customer'} onClick={() => setMobileNavOpen(false)}>
                                    <Button variant="ghost" className="w-full justify-start h-12 text-base font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/5">
                                        <ChefHat className="w-5 h-5 mr-3" />
                                        {t('navigation.dashboard')}
                                    </Button>
                                </Link>

                                {role === 'customer' && (
                                    <>
                                        <Link href="/customer/orders" onClick={() => setMobileNavOpen(false)}>
                                            <Button variant="ghost" className="w-full justify-start h-12 text-base font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/5">
                                                <ClipboardList className="w-5 h-5 mr-3" />
                                                {t('navigation.orders')}
                                            </Button>
                                        </Link>
                                        <Link href="/customer/billing" onClick={() => setMobileNavOpen(false)}>
                                            <Button variant="ghost" className="w-full justify-start h-12 text-base font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/5">
                                                <Receipt className="w-5 h-5 mr-3" />
                                                {t('navigation.billing')}
                                            </Button>
                                        </Link>
                                    </>
                                )}

                                <Link href="/profile" onClick={() => setMobileNavOpen(false)}>
                                    <Button variant="ghost" className="w-full justify-start h-12 text-base font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))] hover:bg-[hsl(var(--primary))]/5">
                                        <User className="w-5 h-5 mr-3" />
                                        {t('navigation.profile')}
                                    </Button>
                                </Link>

                                <div className="mt-4 pt-4 border-t border-[hsl(var(--border))]">
                                    <Button variant="ghost" className="w-full justify-start h-12 text-base text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20" onClick={handleLogout}>
                                        <LogOut className="w-5 h-5 mr-3" />
                                        {t('navigation.logout')}
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col gap-4">
                                <Link href="/login" onClick={() => setMobileNavOpen(false)}>
                                    <Button variant="ghost" className="w-full justify-start h-12 text-base text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
                                        {t('navigation.login')}
                                    </Button>
                                </Link>
                                <Link href="/register" onClick={() => setMobileNavOpen(false)}>
                                    <Button className="w-full h-12 text-base font-semibold shadow-lg shadow-[hsl(var(--primary))]/20">
                                        Get Started
                                    </Button>
                                </Link>
                            </div>
                        )}
                    </nav>

                    {/* Footer / Language */}
                    <div className="mt-8 pt-6 border-t border-[hsl(var(--border))]">
                        <LanguageSwitcher />
                    </div>
                </div>
            </MobileNav>

            {/* Main Content */}
            <main className="container mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-8 flex-1">
                {children}
            </main>

            {/* Footer */}
            <footer className="border-t border-[hsl(var(--border))] mt-auto py-6">
                <div className="container mx-auto px-4 text-center text-xs sm:text-sm text-[hsl(var(--muted-foreground))]">
                    <p className="whitespace-nowrap">© {new Date().getFullYear()} TheLSC. Connecting you with local tiffin vendors.</p>
                </div>
            </footer>

            {/* Logout Confirmation Modal */}
            <Modal
                isOpen={showLogoutConfirm}
                onClose={() => setShowLogoutConfirm(false)}
                size="sm"
            >
                <div className="flex flex-col items-center text-center gap-6 p-2">
                    <div className="flex items-center justify-center w-16 h-16 rounded-full bg-red-500/10 text-red-500 mb-2 ring-1 ring-red-500/20">
                        <LogOut className="w-7 h-7 ml-1" />
                    </div>

                    <p className="text-[hsl(var(--foreground))] text-lg font-medium">
                        Are you sure you want to sign out?
                    </p>

                    <div className="flex items-center gap-3 w-full mt-2">
                        <Button
                            variant="ghost"
                            className="flex-1 h-12 text-base rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/50"
                            onClick={() => setShowLogoutConfirm(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="flex-1 h-12 text-base rounded-xl bg-red-500/90 hover:bg-red-500 text-white shadow-lg shadow-red-500/20 border-0"
                            onClick={onLogoutConfirm}
                        >
                            Sign out
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default Layout;
