'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { CartItem, MenuItem } from '@/lib/types';

interface CartContextType {
    items: CartItem[];
    addItem: (menuItem: MenuItem, quantity?: number) => void;
    removeItem: (menuItemId: string) => void;
    updateQuantity: (menuItemId: string, quantity: number) => void;
    clearCart: () => void;
    totalAmount: number;
    totalItems: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<CartItem[]>([]);

    // Load cart from localStorage on mount (client-side only)
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const savedCart = localStorage.getItem('cart');
        if (savedCart) {
            try {
                const parsed = JSON.parse(savedCart);
                if (Array.isArray(parsed)) {
                    setItems(parsed);
                }
            } catch (e) {
                console.error('Failed to parse cart from localStorage', e);
                localStorage.removeItem('cart');
            }
        }
    }, []);

    // Save cart to localStorage whenever it changes (client-side only)
    useEffect(() => {
        if (typeof window === 'undefined') return;
        localStorage.setItem('cart', JSON.stringify(items));
    }, [items]);

    const addItem = (menuItem: MenuItem, quantity: number = 1) => {
        setItems((prevItems) => {
            const existingItem = prevItems.find((item) => item.menu_item.id === menuItem.id);

            if (existingItem) {
                // Update quantity if item already exists
                return prevItems.map((item) =>
                    item.menu_item.id === menuItem.id
                        ? { ...item, quantity: item.quantity + quantity }
                        : item
                );
            } else {
                // Add new item
                return [...prevItems, { menu_item: menuItem, quantity }];
            }
        });
    };

    const removeItem = (menuItemId: string) => {
        setItems((prevItems) => prevItems.filter((item) => item.menu_item.id !== menuItemId));
    };

    const updateQuantity = (menuItemId: string, quantity: number) => {
        if (quantity <= 0) {
            removeItem(menuItemId);
            return;
        }

        setItems((prevItems) =>
            prevItems.map((item) =>
                item.menu_item.id === menuItemId ? { ...item, quantity } : item
            )
        );
    };

    const clearCart = () => {
        setItems([]);
    };

    const totalAmount = items.reduce(
        (sum, item) => sum + item.menu_item.price * item.quantity,
        0
    );

    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

    const value: CartContextType = {
        items,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        totalAmount,
        totalItems,
    };

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
    const context = useContext(CartContext);
    if (context === undefined) {
        throw new Error('useCart must be used within a CartProvider');
    }
    return context;
}
