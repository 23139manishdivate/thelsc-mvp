'use client';

import React, { createContext, useContext, useSyncExternalStore } from 'react';

type Locale = 'en' | 'hi' | 'mr';

interface LocaleContextType {
    locale: Locale;
    setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleContextType | undefined>(undefined);

let currentLocale: Locale = 'en';
let listeners: Array<() => void> = [];
let isInitialized = false;

const localeStore = {
    subscribe(listener: () => void) {
        listeners = [...listeners, listener];
        return () => {
            listeners = listeners.filter(l => l !== listener);
        };
    },
    getSnapshot() {
        if (!isInitialized && typeof window !== 'undefined') {
            const savedLocale = localStorage.getItem('locale') as Locale;
            if (savedLocale && ['en', 'hi', 'mr'].includes(savedLocale)) {
                currentLocale = savedLocale;
            }
            isInitialized = true;
        }
        return currentLocale;
    },
    getServerSnapshot() {
        return 'en' as Locale;
    },
    setLocale(newLocale: Locale) {
        currentLocale = newLocale;
        if (typeof window !== 'undefined') {
            localStorage.setItem('locale', newLocale);
        }
        listeners.forEach(l => l());
    }
};

export function LocaleProvider({ children }: { children: React.ReactNode }) {
    const locale = useSyncExternalStore(
        localeStore.subscribe,
        localeStore.getSnapshot,
        localeStore.getServerSnapshot
    );

    const setLocale = (newLocale: Locale) => {
        localeStore.setLocale(newLocale);
    };

    return (
        <LocaleContext.Provider value={{ locale, setLocale }}>
            {children}
        </LocaleContext.Provider>
    );
}

export function useLocale() {
    const context = useContext(LocaleContext);
    if (!context) {
        throw new Error('useLocale must be used within LocaleProvider');
    }
    return context;
}
