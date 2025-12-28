'use client';

import React from 'react';
import { X, Menu } from 'lucide-react';
import Button from './ui/button';

interface MobileNavProps {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
}

export function MobileNav({ isOpen, onClose, children }: MobileNavProps) {
    React.useEffect(() => {
        // Prevent body scroll when mobile nav is open
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    return (
        <>
            {/* Backdrop */}
            <div
                className={`fixed inset-0 bg-black/60 z-50 lg:hidden transition-opacity duration-300 ease-in-out ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Drawer */}
            <div
                className={`fixed inset-y-0 right-0 w-[320px] bg-[hsl(var(--background))] dark:bg-[hsl(var(--background))] border-l border-[hsl(var(--border))] shadow-2xl z-50 lg:hidden overflow-y-auto transform transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'
                    }`}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-[hsl(var(--border))]">
                    <span className="text-xl font-bold font-[var(--font-display)] text-[hsl(var(--foreground))]">Menu</span>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        className="rounded-full hover:bg-[hsl(var(--muted))]"
                        aria-label="Close menu"
                    >
                        <X className="w-5 h-5" />
                    </Button>
                </div>

                {/* Content */}
                <div className="p-6 h-[calc(100%-80px)]">
                    {children}
                </div>
            </div>
        </>
    );
}

interface MobileNavTriggerProps {
    onClick: () => void;
}

export function MobileNavTrigger({ onClick }: MobileNavTriggerProps) {
    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={onClick}
            className="lg:hidden"
            aria-label="Open menu"
        >
            <Menu className="w-5 h-5" />
        </Button>
    );
}
