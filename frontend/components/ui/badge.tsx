import React, { HTMLAttributes } from 'react';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    variant?: 'default' | 'success' | 'warning' | 'error' | 'secondary' | 'outline';
}

export const Badge: React.FC<BadgeProps> = ({ className = '', variant = 'default', children, ...props }) => {
    const baseStyles = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors';

    const variantStyles = {
        default: 'bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]',
        success: 'bg-[hsl(var(--success))]/10 text-[hsl(var(--success))] border border-[hsl(var(--success))]/20',
        warning: 'bg-[hsl(var(--warning))]/10 text-[hsl(var(--warning))] border border-[hsl(var(--warning))]/20',
        error: 'bg-[hsl(var(--error))]/10 text-[hsl(var(--error))] border border-[hsl(var(--error))]/20',
        secondary: 'bg-[hsl(var(--secondary))]/10 text-[hsl(var(--secondary))] border border-[hsl(var(--secondary))]/20',
        outline: 'text-[hsl(var(--foreground))] border border-[hsl(var(--border))]',
    };

    return (
        <span className={`${baseStyles} ${variantStyles[variant]} ${className}`} {...props}>
            {children}
        </span>
    );
};

export default Badge;

// Helper function to get badge variant based on order status
export function getOrderStatusBadge(status: string): 'default' | 'success' | 'warning' | 'error' | 'secondary' {
    switch (status) {
        case 'delivered':
            return 'success';
        case 'accepted':
            return 'secondary';
        case 'pending':
            return 'warning';
        case 'cancelled':
            return 'error';
        default:
            return 'default';
    }
}
