'use client';

import React, { useEffect, ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    children: ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    /** Whether clicking the backdrop closes the modal. Defaults to true. Set to false for critical modals. */
    closeOnBackdrop?: boolean;
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'md', closeOnBackdrop = true }) => {
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }

        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (!isOpen) return null;

    const sizeStyles = {
        sm: 'max-w-md',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-4xl',
    };

    const handleBackdropClick = () => {
        if (closeOnBackdrop) {
            onClose();
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={handleBackdropClick}
            />

            {/* Modal */}
            <div className={`relative w-full ${sizeStyles[size]} max-h-[95vh] flex flex-col bg-gradient-to-b from-white/95 to-gray-50/95 dark:from-zinc-900/95 dark:to-black/95 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-3xl shadow-2xl animate-scale-in overflow-hidden`}>
                {/* Header */}
                {title && (
                    <div className="flex items-center justify-between p-4 sm:p-6 border-b border-[hsl(var(--border))] flex-shrink-0">
                        <h2 className="text-lg sm:text-xl font-semibold text-[hsl(var(--foreground))] font-[var(--font-display)] pr-2">
                            {title}
                        </h2>
                        <button
                            onClick={onClose}
                            className="p-1.5 sm:p-1 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] transition-colors flex-shrink-0"
                            aria-label="Close modal"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                )}

                {/* Content */}
                <div className="p-4 sm:p-6 overflow-y-auto flex-1">
                    {children}
                </div>
            </div>
        </div>
    );
};

export default Modal;
