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
        return <div>Loading...</div>;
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
