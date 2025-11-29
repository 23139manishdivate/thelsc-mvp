'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { User } from '@/lib/types';

interface AuthContextType {
    user: User | null;
    role: 'vendor' | 'customer' | null;
    token: string | null;
    isLoading: boolean;
    login: (token: string, user: User, role: 'vendor' | 'customer') => void;
    logout: () => void;
    isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [role, setRole] = useState<'vendor' | 'customer' | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Load auth data from localStorage on mount
    useEffect(() => {
        try {
            const storedToken = localStorage.getItem('access_token');
            const storedUser = localStorage.getItem('user');
            const storedRole = localStorage.getItem('role');

            if (storedToken && storedUser && storedRole && storedUser !== 'undefined') {
                setToken(storedToken);
                setUser(JSON.parse(storedUser));
                setRole(storedRole as 'vendor' | 'customer');
            }
        } catch (error) {
            console.error('Error loading auth data:', error);
            // Clear invalid data
            localStorage.removeItem('access_token');
            localStorage.removeItem('user');
            localStorage.removeItem('role');
        } finally {
            setIsLoading(false);
        }
    }, []);

    const login = (newToken: string, newUser: User, newRole: 'vendor' | 'customer') => {
        // Save to localStorage
        localStorage.setItem('access_token', newToken);
        localStorage.setItem('user', JSON.stringify(newUser));
        localStorage.setItem('role', newRole);

        // Update state
        setToken(newToken);
        setUser(newUser);
        setRole(newRole);
    };

    const logout = () => {
        // Clear localStorage
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        localStorage.removeItem('role');

        // Clear state
        setToken(null);
        setUser(null);
        setRole(null);
    };

    const value: AuthContextType = {
        user,
        role,
        token,
        isLoading,
        login,
        logout,
        isAuthenticated: !!token && !!user,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
