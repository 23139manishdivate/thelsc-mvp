'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { X, Menu } from 'lucide-react';
import Button from './ui/button';

const MOBILE_NAV_ID = 'mobile-nav-drawer';

interface MobileNavProps {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
}

export function MobileNav({ isOpen, onClose, children }: MobileNavProps) {
    const drawerRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);

    // Handle escape key press
    const handleKeyDown = useCallback((event: KeyboardEvent) => {
        if (event.key === 'Escape' && isOpen) {
            onClose();
        }
    }, [isOpen, onClose]);

    useEffect(() => {
        // Prevent body scroll when mobile nav is open
        if (isOpen) {
            document.body.style.overflow = 'hidden';
            document.addEventListener('keydown', handleKeyDown);

            // Focus the close button when drawer opens
            setTimeout(() => closeButtonRef.current?.focus(), 100);
        } else {
            document.body.style.overflow = '';
        }

        return () => {
            document.body.style.overflow = '';
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, handleKeyDown]);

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
            <nav
                ref={drawerRef}
                id={MOBILE_NAV_ID}
                role="dialog"
                aria-modal="true"
                aria-label="Mobile navigation menu"
                aria-hidden={!isOpen}
                className={`fixed inset-y-0 right-0 w-[320px] bg-[hsl(var(--background))] dark:bg-[hsl(var(--background))] border-l border-[hsl(var(--border))] shadow-2xl z-50 lg:hidden overflow-y-auto transform transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : 'translate-x-full'
                    }`}
            >
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-[hsl(var(--border))]">
                    <span className="text-xl font-(--font-display) text-[hsl(var(--foreground))]">Menu</span>
                    <Button
                        ref={closeButtonRef}
                        variant="ghost"
                        size="icon"
                        onClick={onClose}
                        className="rounded-full hover:bg-[hsl(var(--muted))]"
                        aria-label="Close navigation menu"
                    >
                        <X className="w-5 h-5" />
                    </Button>
                </div>

                {/* Content */}
                <div className="p-6 h-[calc(100%-80px)]">
                    {children}
                </div>
            </nav>
        </>
    );
}

interface MobileNavTriggerProps {
    onClick: () => void;
    isOpen?: boolean;
}

export function MobileNavTrigger({ onClick, isOpen = false }: MobileNavTriggerProps) {
    return (
        <Button
            variant="ghost"
            size="sm"
            onClick={onClick}
            className="lg:hidden"
            aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isOpen}
            aria-controls={MOBILE_NAV_ID}
        >
            <Menu className="w-5 h-5" />
        </Button>
    );
}
