/**
 * Auth API
 * 
 * Authentication and user management endpoints.
 */

import { apiClient } from './client';
import type {
    RegisterRequest,
    LoginRequest,
    LoginResponse,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    ResetPasswordRequest,
    ResetPasswordResponse,
} from '@/src/types';

export const authApi = {
    register: async (data: RegisterRequest): Promise<LoginResponse> => {
        const response = await apiClient.post<LoginResponse>('/auth/register', data);
        return response.data;
    },

    login: async (data: LoginRequest): Promise<LoginResponse> => {
        const response = await apiClient.post<LoginResponse>('/auth/login', data);
        return response.data;
    },

    forgotPassword: async (data: ForgotPasswordRequest): Promise<ForgotPasswordResponse> => {
        const response = await apiClient.post<ForgotPasswordResponse>('/auth/forgot-password', data);
        return response.data;
    },

    resetPassword: async (data: ResetPasswordRequest): Promise<ResetPasswordResponse> => {
        const response = await apiClient.post<ResetPasswordResponse>('/auth/reset-password', data);
        return response.data;
    },

    registerVendor: async (data: { phone: string }): Promise<LoginResponse> => {
        const response = await apiClient.post<LoginResponse>('/auth/register-vendor', data);
        return response.data;
    },
};

export const usersApi = {
    sync: async (data: {
        email: string;
        name: string;
        role: 'customer' | 'vendor';
        phone?: string
    }): Promise<{
        id: string;
        clerk_id: string;
        email: string;
        name: string;
        phone: string | null;
        role: string;
        is_new_user: boolean;
    }> => {
        const response = await apiClient.post('/users/sync', data);
        return response.data;
    },

    me: async (): Promise<{
        id: string;
        clerk_id: string;
        email: string;
        name: string;
        phone: string | null;
        role: string;
    }> => {
        const response = await apiClient.get('/users/me');
        return response.data;
    },

    checkEmail: async (email: string): Promise<{ exists: boolean; has_clerk_id: boolean }> => {
        const response = await apiClient.get(`/users/check-email/${encodeURIComponent(email)}`);
        return response.data;
    },
};
