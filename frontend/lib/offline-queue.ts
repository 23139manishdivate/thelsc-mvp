/**
 * Offline Order Queue - IndexedDB Implementation
 * 
 * Stores orders placed while offline and syncs them when back online.
 * Uses IndexedDB for persistent storage across browser sessions.
 */

const DB_NAME = 'thelsc_offline';
const DB_VERSION = 1;
const ORDERS_STORE = 'pending_orders';
const NOTIFICATIONS_STORE = 'pending_notifications';

export interface PendingOrder {
    id: string;
    vendorId: string;
    items: Array<{
        menuItemId: string;
        name: string;
        quantity: number;
        price: number;
    }>;
    mealType: 'lunch' | 'dinner';
    orderDate: string;
    totalAmount: number;
    notes?: string;
    createdAt: string;
    retryCount: number;
    lastError?: string;
}

export interface PendingNotification {
    id: string;
    type: string;
    title: string;
    message: string;
    data: Record<string, unknown>;
    createdAt: string;
}

let db: IDBDatabase | null = null;

/**
 * Initialize the IndexedDB database
 */
async function initDB(): Promise<IDBDatabase> {
    if (db) return db;

    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = () => {
            console.error('[OfflineQueue] Failed to open IndexedDB:', request.error);
            reject(request.error);
        };

        request.onsuccess = () => {
            db = request.result;
            console.log('[OfflineQueue] IndexedDB initialized');
            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            const database = (event.target as IDBOpenDBRequest).result;

            // Create pending orders store
            if (!database.objectStoreNames.contains(ORDERS_STORE)) {
                const orderStore = database.createObjectStore(ORDERS_STORE, { keyPath: 'id' });
                orderStore.createIndex('createdAt', 'createdAt', { unique: false });
                orderStore.createIndex('vendorId', 'vendorId', { unique: false });
                console.log('[OfflineQueue] Created pending_orders store');
            }

            // Create pending notifications store
            if (!database.objectStoreNames.contains(NOTIFICATIONS_STORE)) {
                const notifStore = database.createObjectStore(NOTIFICATIONS_STORE, { keyPath: 'id' });
                notifStore.createIndex('createdAt', 'createdAt', { unique: false });
                console.log('[OfflineQueue] Created pending_notifications store');
            }
        };
    });
}

/**
 * Queue an order for offline sync
 */
export async function queueOfflineOrder(order: Omit<PendingOrder, 'id' | 'createdAt' | 'retryCount'>): Promise<string> {
    const database = await initDB();

    const pendingOrder: PendingOrder = {
        ...order,
        id: `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        createdAt: new Date().toISOString(),
        retryCount: 0,
    };

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([ORDERS_STORE], 'readwrite');
        const store = transaction.objectStore(ORDERS_STORE);
        const request = store.add(pendingOrder);

        request.onsuccess = () => {
            console.log('[OfflineQueue] Order queued for offline sync:', pendingOrder.id);

            // Register for background sync if available
            if ('serviceWorker' in navigator && 'SyncManager' in window) {
                navigator.serviceWorker.ready.then((registration) => {
                    // @ts-expect-error - SyncManager type not in lib.dom.d.ts
                    registration.sync.register('order-sync').catch(() => {
                        // Background sync not available
                    });
                });
            }

            resolve(pendingOrder.id);
        };

        request.onerror = () => {
            console.error('[OfflineQueue] Failed to queue order:', request.error);
            reject(request.error);
        };
    });
}

/**
 * Get all pending orders
 */
export async function getPendingOrders(): Promise<PendingOrder[]> {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([ORDERS_STORE], 'readonly');
        const store = transaction.objectStore(ORDERS_STORE);
        const request = store.getAll();

        request.onsuccess = () => {
            resolve(request.result || []);
        };

        request.onerror = () => {
            console.error('[OfflineQueue] Failed to get pending orders:', request.error);
            reject(request.error);
        };
    });
}

/**
 * Update a pending order (e.g., increment retry count)
 */
export async function updatePendingOrder(id: string, updates: Partial<PendingOrder>): Promise<void> {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([ORDERS_STORE], 'readwrite');
        const store = transaction.objectStore(ORDERS_STORE);
        const getRequest = store.get(id);

        getRequest.onsuccess = () => {
            const order = getRequest.result;
            if (order) {
                const updated = { ...order, ...updates };
                store.put(updated);
                resolve();
            } else {
                reject(new Error('Order not found'));
            }
        };

        getRequest.onerror = () => reject(getRequest.error);
    });
}

/**
 * Remove a pending order (after successful sync)
 */
export async function removePendingOrder(id: string): Promise<void> {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([ORDERS_STORE], 'readwrite');
        const store = transaction.objectStore(ORDERS_STORE);
        const request = store.delete(id);

        request.onsuccess = () => {
            console.log('[OfflineQueue] Removed pending order:', id);
            resolve();
        };

        request.onerror = () => {
            console.error('[OfflineQueue] Failed to remove order:', request.error);
            reject(request.error);
        };
    });
}

/**
 * Get pending order count
 */
export async function getPendingOrderCount(): Promise<number> {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([ORDERS_STORE], 'readonly');
        const store = transaction.objectStore(ORDERS_STORE);
        const request = store.count();

        request.onsuccess = () => {
            resolve(request.result);
        };

        request.onerror = () => {
            reject(request.error);
        };
    });
}

/**
 * Sync all pending orders to the server
 * Called when coming back online or via background sync
 */
export async function syncPendingOrders(
    submitOrder: (order: PendingOrder) => Promise<boolean>
): Promise<{ synced: number; failed: number }> {
    const pendingOrders = await getPendingOrders();
    let synced = 0;
    let failed = 0;

    console.log(`[OfflineQueue] Syncing ${pendingOrders.length} pending orders...`);

    for (const order of pendingOrders) {
        try {
            const success = await submitOrder(order);

            if (success) {
                await removePendingOrder(order.id);
                synced++;
                console.log(`[OfflineQueue] Synced order: ${order.id}`);
            } else {
                // Increment retry count
                await updatePendingOrder(order.id, {
                    retryCount: order.retryCount + 1,
                    lastError: 'Submission failed',
                });
                failed++;
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            await updatePendingOrder(order.id, {
                retryCount: order.retryCount + 1,
                lastError: errorMessage,
            });
            failed++;
            console.error(`[OfflineQueue] Failed to sync order ${order.id}:`, error);
        }
    }

    console.log(`[OfflineQueue] Sync complete. Synced: ${synced}, Failed: ${failed}`);
    return { synced, failed };
}

/**
 * Queue a notification for display when back online
 */
export async function queueOfflineNotification(
    notification: Omit<PendingNotification, 'id' | 'createdAt'>
): Promise<void> {
    const database = await initDB();

    const pendingNotif: PendingNotification = {
        ...notification,
        id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        createdAt: new Date().toISOString(),
    };

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([NOTIFICATIONS_STORE], 'readwrite');
        const store = transaction.objectStore(NOTIFICATIONS_STORE);
        const request = store.add(pendingNotif);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

/**
 * Get and clear pending notifications
 */
export async function consumePendingNotifications(): Promise<PendingNotification[]> {
    const database = await initDB();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction([NOTIFICATIONS_STORE], 'readwrite');
        const store = transaction.objectStore(NOTIFICATIONS_STORE);
        const getRequest = store.getAll();

        getRequest.onsuccess = () => {
            const notifications = getRequest.result || [];

            // Clear all notifications after getting them
            store.clear();

            resolve(notifications);
        };

        getRequest.onerror = () => reject(getRequest.error);
    });
}

/**
 * Check if we're online
 */
export function isOnline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine;
}

/**
 * Register online/offline event listeners
 */
export function registerNetworkListeners(
    onOnline: () => void,
    onOffline: () => void
): () => void {
    if (typeof window === 'undefined') {
        return () => { };
    }

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
    };
}
