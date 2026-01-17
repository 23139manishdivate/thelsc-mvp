/**
 * API Client Core
 * 
 * Base axios instance and interceptors for API communication.
 */

import axios, { AxiosInstance, AxiosError } from 'axios';

// Dynamically determine API URL based on the current host
const getApiUrl = (): string => {
    if (process.env.NEXT_PUBLIC_API_URL) {
        return process.env.NEXT_PUBLIC_API_URL;
    }

    // In browser environment, use the current hostname
    if (typeof window !== 'undefined') {
        const hostname = window.location.hostname;
        // If accessing via network IP, use that IP for API calls
        if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
            return `http://${hostname}:8000`;
        }
    }

    // Default to localhost for server-side rendering and local development
    return 'http://127.0.0.1:8000';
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

// Token retrieval with timeout
const getTokenWithTimeout = async (timeoutMs: number = 5000): Promise<string | null> => {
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
            const token = await getTokenWithTimeout(5000);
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
