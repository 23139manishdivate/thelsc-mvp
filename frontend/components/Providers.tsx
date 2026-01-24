'use client';

import { ReactNode, useState, useEffect } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { LocaleProvider, useLocale } from '@/contexts/LocaleContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { NextIntlClientProvider } from 'next-intl';
import { Toaster } from 'sonner';

function IntlWrapper({ children }: { children: ReactNode }) {
    const { locale } = useLocale();
    const [messages, setMessages] = useState<unknown>(null);

    useEffect(() => {
        import(`@/messages/${locale}.json`)
            .then((module) => setMessages(module.default))
            .catch((error) => console.error('Failed to load messages:', error));
    }, [locale]);

    if (!messages) {
        return (
            <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center">
                {/* Subtle background gradient */}
                <div className="absolute inset-0 bg-linear-to-br from-emerald-950/20 via-zinc-950 to-zinc-950 pointer-events-none" />

                {/* Loading content */}
                <div className="relative z-10 flex flex-col items-center gap-6">
                    {/* App branding */}
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-linear-to-br from-emerald-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                            <span className="text-white font-bold text-lg">L</span>
                        </div>
                        <span className="text-xl font-bold text-white tracking-tight">TheLSC</span>
                    </div>

                    {/* Spinner */}
                    <div className="relative">
                        <div className="w-8 h-8 border-2 border-zinc-800 rounded-full" />
                        <div className="absolute inset-0 w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                    </div>

                    {/* Loading text */}
                    <p className="text-sm text-zinc-500 font-medium">Loading...</p>
                </div>
            </div>
        );
    }

    return (
        <NextIntlClientProvider locale={locale} messages={messages}>
            {children}
        </NextIntlClientProvider>
    );
}

export function Providers({ children }: { children: ReactNode }) {
    return (
        <ThemeProvider>
            <LocaleProvider>
                <IntlWrapper>
                    <AuthProvider>
                        <NotificationProvider>
                            <CartProvider>
                                {children}
                                <Toaster />
                            </CartProvider>
                        </NotificationProvider>
                    </AuthProvider>
                </IntlWrapper>
            </LocaleProvider>
        </ThemeProvider>
    );
}
