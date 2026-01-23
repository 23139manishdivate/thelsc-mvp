/**
 * API Client Core
 * 
 * Base axios instance and interceptors for API communication.
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// Dynamically determine API URL based on the current host
const getApiUrl = (): string => {
    // 1. Prefer Environment Variable (Production & Local override)
    if (process.env.NEXT_PUBLIC_API_URL) {
        return process.env.NEXT_PUBLIC_API_URL;
    }

    // 2. Browser Environment Logic
    if (typeof window !== 'undefined') {
        const hostname = window.location.hostname;

        // Localhost -> Local Backend
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
            return 'http://127.0.0.1:8000';
        }

        // Local Network IP (e.g. 192.168.x.x) -> Assume Local Backend on Port 8000
        // matches standard IPv4 format
        const isIpAddress = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);
        if (isIpAddress) {
            return `http://${hostname}:8000`;
        }
    }

    // 3. Safety Fallback for Production (if Env Var is missing)
    // Prevents "infinite loading" by defaulting to the real backend instead of broken hostname:8000
    return 'https://thelsc-backend.onrender.com';
};

// Export for debugging
export const API_URL = getApiUrl();

// Token getter for Clerk authentication
let tokenGetter: (() => Promise<string | null>) | null = null;

export const setTokenGetter = (getter: () => Promise<string | null>) => {
    tokenGetter = getter;
};

export const clearTokenGetter = () => {
    tokenGetter = null;
};

// Token retrieval with timeout (reduced from 5s to 2s - tokens should be cached)
const getTokenWithTimeout = async (timeoutMs: number = 2000): Promise<string | null> => {
    if (!tokenGetter) return null;

    return Promise.race([
        tokenGetter(),
        new Promise<null>((resolve) => {
            setTimeout(() => {
                console.warn(`Token retrieval timed out after ${timeoutMs}ms`);
                resolve(null);
            }, timeoutMs);
        })
    ]);
};

// Create axios instance
export const apiClient: AxiosInstance = axios.create({
    headers: {
        'Content-Type': 'application/json',
        'Connection': 'keep-alive',
    },
    timeout: 15000,
});

// Request interceptor
apiClient.interceptors.request.use(
    async (config) => {
        config.baseURL = getApiUrl();

        try {
            const token = await getTokenWithTimeout(2000);
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
        } catch (error) {
            console.warn('Failed to get auth token:', error);
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor
apiClient.interceptors.response.use(
    (response) => response,
    (error: AxiosError) => {
        if (error.response?.status === 401) {
            console.warn('401 Unauthorized - Clerk will handle re-authentication');
        }
        return Promise.reject(error);
    }
);

export { axios };
