/**
 * Real-time Notification Manager
 * 
 * Handles Server-Sent Events (SSE) connection for instant notification delivery.
 * Falls back to polling when SSE is not available or disconnects.
 */

import { api } from './api';

// Connection states
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

// Event types from server
interface SSEEvent {
    type: string;
    data: unknown;
    timestamp: string;
}

interface NotificationEvent {
    id: string;
    type: string;
    title: string;
    message: string;
    data: Record<string, unknown>;
    is_critical: boolean;
    is_read: boolean;
    created_at: string;
}

// Event handlers type
type NotificationHandler = (notification: NotificationEvent) => void;
type ConnectionHandler = (state: ConnectionState) => void;

class RealtimeManager {
    private eventSource: EventSource | null = null;
    private reconnectAttempts = 0;
    private maxReconnectAttempts = 10; // Increased from 5 for better resilience
    private reconnectDelay = 500; // Start with 0.5 second for faster reconnect
    private maxReconnectDelay = 15000; // Max 15 seconds (reduced from 30)
    private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    private connectionState: ConnectionState = 'disconnected';
    private notificationHandlers: Set<NotificationHandler> = new Set();
    private connectionHandlers: Set<ConnectionHandler> = new Set();

    private apiUrl: string = '';
    private getToken: (() => Promise<string | null>) | null = null;
    private isInitialized: boolean = false;
    private visibilityHandler: (() => void) | null = null;

    /**
     * Initialize the realtime manager with API URL and token getter
     */
    initialize(apiUrl: string, tokenGetter: () => Promise<string | null>) {
        this.apiUrl = apiUrl;
        this.getToken = tokenGetter;

        // Set up visibility change listener to reconnect when page becomes visible
        if (typeof document !== 'undefined' && !this.isInitialized) {
            this.visibilityHandler = () => {
                if (document.visibilityState === 'visible' && this.connectionState !== 'connected') {
                    console.log('[Realtime] Page became visible, attempting reconnect...');
                    this.reconnectAttempts = 0; // Reset attempts on visibility change
                    this.connect();
                }
            };
            document.addEventListener('visibilitychange', this.visibilityHandler);
            this.isInitialized = true;
        }
    }

    /**
     * Connect to the SSE endpoint
     */
    async connect(): Promise<void> {
        // Check if SSE is supported
        if (typeof EventSource === 'undefined') {
            console.warn('[Realtime] EventSource not supported, falling back to polling');
            this.setConnectionState('error');
            return;
        }

        // Don't reconnect if already connected or connecting
        if (this.connectionState === 'connected' || this.connectionState === 'connecting') {
            return;
        }

        // Get auth token
        if (!this.getToken) {
            console.warn('[Realtime] Token getter not set');
            return;
        }

        const token = await this.getToken();
        if (!token) {
            console.warn('[Realtime] No auth token available');
            return;
        }

        this.setConnectionState('connecting');

        try {
            // EventSource doesn't support custom headers, so we pass token via query param
            // This is a common pattern for SSE auth
            const url = `${this.apiUrl}/realtime/events?token=${encodeURIComponent(token)}`;

            // Create EventSource (no withCredentials needed since we're using query param auth)
            this.eventSource = new EventSource(url);

            // Connection opened
            this.eventSource.onopen = () => {
                console.log('[Realtime] Connected');
                this.reconnectAttempts = 0;
                this.reconnectDelay = 1000;
                this.setConnectionState('connected');
            };

            // Handle notifications
            this.eventSource.addEventListener('notification', (event) => {
                try {
                    const data = JSON.parse(event.data) as NotificationEvent;
                    this.handleNotification(data);
                } catch (error) {
                    console.error('[Realtime] Failed to parse notification:', error);
                }
            });

            // Handle connection event
            this.eventSource.addEventListener('connected', (event) => {
                console.log('[Realtime] Connection confirmed:', event.data);
            });

            // Handle heartbeat
            this.eventSource.addEventListener('heartbeat', () => {
                // Connection is alive, nothing to do
            });

            // Handle errors
            this.eventSource.onerror = (error) => {
                console.error('[Realtime] Connection error:', error);
                this.handleDisconnect();
            };

        } catch (error) {
            console.error('[Realtime] Failed to connect:', error);
            this.setConnectionState('error');
            this.scheduleReconnect();
        }
    }

    /**
     * Disconnect from SSE
     */
    disconnect(): void {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
        }

        this.reconnectAttempts = 0;
        this.setConnectionState('disconnected');
        console.log('[Realtime] Disconnected');
    }

    /**
     * Handle disconnect and schedule reconnect
     */
    private handleDisconnect(): void {
        if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
        }

        this.setConnectionState('disconnected');
        this.scheduleReconnect();
    }

    /**
     * Schedule a reconnection with exponential backoff
     */
    private scheduleReconnect(): void {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            console.warn('[Realtime] Max reconnect attempts reached');
            this.setConnectionState('error');
            return;
        }

        // Exponential backoff with jitter
        const delay = Math.min(
            this.reconnectDelay * Math.pow(2, this.reconnectAttempts) + Math.random() * 1000,
            this.maxReconnectDelay
        );

        console.log(`[Realtime] Reconnecting in ${Math.round(delay)}ms (attempt ${this.reconnectAttempts + 1})`);

        this.reconnectTimer = setTimeout(() => {
            this.reconnectAttempts++;
            this.connect();
        }, delay);
    }

    /**
     * Update connection state and notify handlers
     */
    private setConnectionState(state: ConnectionState): void {
        if (this.connectionState !== state) {
            this.connectionState = state;
            this.connectionHandlers.forEach(handler => handler(state));
        }
    }

    /**
     * Handle incoming notification
     */
    private handleNotification(notification: NotificationEvent): void {
        console.log('[Realtime] Notification received:', notification.type);
        this.notificationHandlers.forEach(handler => {
            try {
                handler(notification);
            } catch (error) {
                console.error('[Realtime] Notification handler error:', error);
            }
        });
    }

    /**
     * Subscribe to notifications
     */
    onNotification(handler: NotificationHandler): () => void {
        this.notificationHandlers.add(handler);
        return () => this.notificationHandlers.delete(handler);
    }

    /**
     * Subscribe to connection state changes
     */
    onConnectionChange(handler: ConnectionHandler): () => void {
        this.connectionHandlers.add(handler);
        // Immediately notify of current state
        handler(this.connectionState);
        return () => this.connectionHandlers.delete(handler);
    }

    /**
     * Get current connection state
     */
    getState(): ConnectionState {
        return this.connectionState;
    }

    /**
     * Check if connected
     */
    isConnected(): boolean {
        return this.connectionState === 'connected';
    }

    /**
     * Update app badge (if supported)
     */
    async updateBadge(count: number): Promise<void> {
        try {
            if ('setAppBadge' in navigator) {
                if (count > 0) {
                    await (navigator as Navigator & { setAppBadge: (count: number) => Promise<void> }).setAppBadge(count);
                } else {
                    await (navigator as Navigator & { clearAppBadge: () => Promise<void> }).clearAppBadge();
                }
            }

            // Also notify service worker
            if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({
                    type: 'UPDATE_BADGE',
                    count
                });
            }
        } catch (error) {
            console.warn('[Realtime] Failed to update badge:', error);
        }
    }
}

// Singleton instance
export const realtimeManager = new RealtimeManager();

// Helper hook for React components
export function useRealtimeNotifications(
    onNotification: NotificationHandler,
    deps: React.DependencyList = []
): ConnectionState {
    // This is a placeholder that should be used with React's useEffect
    // The actual implementation should be in the NotificationContext
    return 'disconnected';
}
