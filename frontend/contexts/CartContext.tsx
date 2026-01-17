'use client';

import React, { createContext, useContext, useSyncExternalStore, ReactNode } from 'react';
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

const emptyCart: CartItem[] = [];
let memoryCart: CartItem[] = [];
let listeners: Array<() => void> = [];
let isInitialized = false;

const cartStore = {
    subscribe(listener: () => void) {
        listeners = [...listeners, listener];
        return () => {
            listeners = listeners.filter(l => l !== listener);
        };
    },
    getSnapshot() {
        if (!isInitialized && typeof window !== 'undefined') {
            const saved = localStorage.getItem('cart');
            if (saved) {
                try {
                    const parsed = JSON.parse(saved);
                    if (Array.isArray(parsed)) memoryCart = parsed;
                } catch (e) {
                    console.error('Failed to parse cart from localStorage', e);
                }
            }
            isInitialized = true;
        }
        return memoryCart;
    },
    getServerSnapshot() {
        return emptyCart;
    },
    setItems(newItems: CartItem[]) {
        memoryCart = newItems;
        if (typeof window !== 'undefined') {
            localStorage.setItem('cart', JSON.stringify(newItems));
        }
        listeners.forEach(l => l());
    }
};

export function CartProvider({ children }: { children: ReactNode }) {
    const items = useSyncExternalStore(
        cartStore.subscribe,
        cartStore.getSnapshot,
        cartStore.getServerSnapshot
    );

    const addItem = (menuItem: MenuItem, quantity: number = 1) => {
        const prevItems = items;
        const existingItem = prevItems.find((item) => item.menu_item.id === menuItem.id);

        let newItems;
        if (existingItem) {
            // Update quantity if item already exists
            newItems = prevItems.map((item) =>
                item.menu_item.id === menuItem.id
                    ? { ...item, quantity: item.quantity + quantity }
                    : item
            );
        } else {
            // Add new item
            newItems = [...prevItems, { menu_item: menuItem, quantity }];
        }
        cartStore.setItems(newItems);
    };

    const removeItem = (menuItemId: string) => {
        cartStore.setItems(items.filter((item) => item.menu_item.id !== menuItemId));
    };

    const updateQuantity = (menuItemId: string, quantity: number) => {
        if (quantity <= 0) {
            removeItem(menuItemId);
            return;
        }

        cartStore.setItems(
            items.map((item) =>
                item.menu_item.id === menuItemId ? { ...item, quantity } : item
            )
        );
    };

    const clearCart = () => {
        cartStore.setItems([]);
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
