import React, { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
    variant?: 'default' | 'glass';
    hover?: boolean;
}

export function Card({ className = '', variant = 'default', hover = false, children, ...props }: CardProps) {
    const baseStyles = 'rounded-xl transition-all duration-200';
    const variantStyles = {
        default: 'bg-white dark:bg-[hsl(var(--muted))] border border-[hsl(var(--border))] shadow-md',
        glass: 'glass shadow-lg',
    };
    const hoverStyles = hover ? 'hover:shadow-xl hover:-translate-y-1 cursor-pointer' : '';

    return (
        <div
            className={`${baseStyles} ${variantStyles[variant]} ${hoverStyles} ${className}`}
            {...props}
        >
            {children}
        </div>
    );
}

export function CardHeader({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={`p-6 pb-4 ${className}`} {...props}>
            {children}
        </div>
    );
}

export function CardAction({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={`ml-auto flex items-center gap-2 ${className}`} {...props}>
            {children}
        </div>
    );
}

export function CardTitle({ className = '', children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
    return (
        <h3 className={`text-xl font-semibold text-[hsl(var(--foreground))] font-[var(--font-display)] ${className}`} {...props}>
            {children}
        </h3>
    );
}

export function CardDescription({ className = '', children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
    return (
        <p className={`text-sm text-[hsl(var(--muted-foreground))] mt-1 ${className}`} {...props}>
            {children}
        </p>
    );
}

export function CardContent({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={`p-6 pt-0 ${className}`} {...props}>
            {children}
        </div>
    );
}

export function CardFooter({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={`p-6 pt-0 flex items-center gap-2 ${className}`} {...props}>
            {children}
        </div>
    );
}
