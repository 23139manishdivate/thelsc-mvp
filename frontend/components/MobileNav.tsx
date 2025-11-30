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

    if (!isOpen) return null;

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/50 z-50 lg:hidden"
                onClick={onClose}
                aria-hidden="true"
            />

            {/* Drawer */}
            <div className="fixed inset-y-0 right-0 w-[280px] bg-white dark:bg-[hsl(var(--muted))] shadow-xl z-50 lg:hidden overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-[hsl(var(--border))]">
                    <h2 className="text-lg font-semibold text-[hsl(var(--foreground))]">Menu</h2>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                        aria-label="Close menu"
                    >
                        <X className="w-5 h-5" />
                    </Button>
                </div>

                {/* Content */}
                <div className="p-4">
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
