'use client';

import React, { useState } from 'react';
import { useLocale } from '@/contexts/LocaleContext';
import { Globe, Check } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const languages = [
    { code: 'en' as const, name: 'English', nativeName: 'English' },
    { code: 'hi' as const, name: 'Hindi', nativeName: 'हिंदी' },
    { code: 'mr' as const, name: 'Marathi', nativeName: 'मराठी' },
];

export default function LanguageSwitcher() {
    const { locale, setLocale } = useLocale();
    const [isOpen, setIsOpen] = useState(false);

    const currentLanguage = languages.find(lang => lang.code === locale) || languages[0];

    const handleLanguageChange = (langCode: 'en' | 'hi' | 'mr') => {
        setLocale(langCode);
        setIsOpen(false);
        // Reload to apply translations
        window.location.reload();
    };

    return (
        <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
            <DropdownMenuTrigger asChild>
                <button
                    className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-[hsl(var(--muted))] transition-colors"
                    aria-label="Select language"
                >
                    <Globe className="w-5 h-5" />
                    <span className="hidden sm:inline text-sm font-medium">
                        {currentLanguage.nativeName}
                    </span>
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
                {languages.map((language) => (
                    <DropdownMenuItem
                        key={language.code}
                        onClick={() => handleLanguageChange(language.code)}
                        className="flex items-center justify-between cursor-pointer"
                    >
                        <span className="flex flex-col">
                            <span className="font-medium">{language.nativeName}</span>
                            <span className="text-xs text-[hsl(var(--muted-foreground))]">
                                {language.name}
                            </span>
                        </span>
                        {locale === language.code && (
                            <Check className="w-4 h-4 text-[hsl(var(--primary))]" />
                        )}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
