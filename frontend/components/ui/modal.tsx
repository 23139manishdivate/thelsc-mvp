'use client';

import React, { useEffect, ReactNode, useId, useRef, useCallback } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    /** Optional description for screen readers. If not provided, content serves as description. */
    description?: string;
    children: ReactNode;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    /** Whether clicking the backdrop closes the modal. Defaults to true. Set to false for critical modals. */
    closeOnBackdrop?: boolean;
}

export const Modal: React.FC<ModalProps> = ({
    isOpen,
    onClose,
    title,
    description,
    children,
    size = 'md',
    closeOnBackdrop = true
}) => {
    const uniqueId = useId();
    const titleId = `modal-title-${uniqueId}`;
    const descriptionId = `modal-desc-${uniqueId}`;
    const modalRef = useRef<HTMLDivElement>(null);
    const previousActiveElement = useRef<HTMLElement | null>(null);
    const hasInitialFocused = useRef(false);

    // Handle escape key press
    const handleKeyDown = useCallback((event: KeyboardEvent) => {
        if (event.key === 'Escape' && closeOnBackdrop) {
            onClose();
        }
    }, [onClose, closeOnBackdrop]);

    useEffect(() => {
        if (isOpen) {
            // Store the previously focused element only on initial open
            if (!hasInitialFocused.current) {
                previousActiveElement.current = document.activeElement as HTMLElement;
            }

            // Prevent body scroll
            document.body.style.overflow = 'hidden';

            // Add escape key listener
            document.addEventListener('keydown', handleKeyDown);

            // Focus the modal only on initial open (not on every re-render)
            if (!hasInitialFocused.current) {
                modalRef.current?.focus();
                hasInitialFocused.current = true;
            }
        } else {
            // Reset initial focus tracker when modal closes
            hasInitialFocused.current = false;
            document.body.style.overflow = 'unset';

            // Restore focus to the previously focused element
            previousActiveElement.current?.focus();
        }

        return () => {
            document.body.style.overflow = 'unset';
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, handleKeyDown]);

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
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-fade-in"
            role="presentation"
        >
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                onClick={handleBackdropClick}
                aria-hidden="true"
            />

            {/* Modal Dialog */}
            <div
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                aria-describedby={descriptionId}
                tabIndex={-1}
                className={`relative w-full ${sizeStyles[size]} max-h-[95vh] flex flex-col bg-linear-to-b from-white/95 to-gray-50/95 dark:from-zinc-900/95 dark:to-black/95 backdrop-blur-xl border border-black/5 dark:border-white/10 rounded-3xl shadow-2xl animate-scale-in overflow-hidden focus:outline-none`}
            >
                {/* Header */}
                {title && (
                    <div className="flex items-center justify-between p-4 sm:p-6 border-b border-[hsl(var(--border))] shrink-0">
                        <h2
                            id={titleId}
                            className="text-lg sm:text-xl text-[hsl(var(--foreground))] font-(--font-display) pr-2"
                        >
                            {title}
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 sm:p-1 rounded-lg text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] transition-colors shrink-0"
                            aria-label="Close modal"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                )}

                {/* Screen reader description */}
                {description && (
                    <p id={descriptionId} className="sr-only">
                        {description}
                    </p>
                )}

                {/* Content */}
                <div
                    id={!description ? descriptionId : undefined}
                    className="p-4 sm:p-6 overflow-y-auto flex-1"
                >
                    {children}
                </div>
            </div>
        </div>
    );
};

export default Modal;
