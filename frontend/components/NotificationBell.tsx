"use client"

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence, PanInfo } from 'framer-motion'
import {
    Bell,
    CheckCheck,
    AlertTriangle,
    CheckCircle2,
    Package,
    XCircle,
    Clock,
    ShoppingBag,
    Ban
} from 'lucide-react'
import Button from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useNotifications } from '@/contexts/NotificationContext'
import type { NotificationType, Notification } from '@/lib/types'

// Critical notification types
const CRITICAL_TYPES: NotificationType[] = [
    'order_cancelled_by_vendor',
    'new_order',
    'vendor_unavailable_lunch',
    'vendor_unavailable_dinner',
    'vendor_unavailable_full_day',
]

// Get icon based on notification type
const getNotificationIcon = (type: NotificationType, isCritical: boolean) => {
    const iconClass = "h-5 w-5 shrink-0"

    // Critical notifications
    if (isCritical || CRITICAL_TYPES.includes(type)) {
        if (type === 'order_cancelled_by_vendor' || type === 'order_cancelled_by_customer') {
            return <XCircle className={`${iconClass} text-red-500`} />
        }
        if (type === 'vendor_unavailable_lunch' || type === 'vendor_unavailable_dinner' || type === 'vendor_unavailable_full_day') {
            return <Ban className={`${iconClass} text-orange-500`} />
        }
        return <AlertTriangle className={`${iconClass} text-orange-500`} />
    }

    // Regular notifications
    switch (type) {
        case 'order_accepted':
            return <CheckCircle2 className={`${iconClass} text-green-500`} />
        case 'order_delivered':
            return <Package className={`${iconClass} text-blue-500`} />
        case 'new_order':
            return <ShoppingBag className={`${iconClass} text-[hsl(var(--primary))]`} />
        case 'order_update':
            return <Clock className={`${iconClass} text-[hsl(var(--primary))]`} />
        default:
            return <Bell className={`${iconClass}`} />
    }
}

// Format relative time
const formatRelativeTime = (dateString: string): string => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMins / 60)
    const diffDays = Math.floor(diffHours / 24)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return date.toLocaleDateString()
}

// Get navigation path based on notification type and user role
// Get navigation path based on notification type and user role
const getNotificationPath = (notification: Notification): string | null => {
    const { type } = notification

    // Order-related notifications
    if (type === 'new_order' || type === 'order_cancelled_by_customer') {
        // Vendor receives these - go to vendor orders
        return '/vendor?tab=orders'
    }

    if (type === 'order_accepted' || type === 'order_delivered' || type === 'order_cancelled_by_vendor') {
        // Customer receives these - go to customer orders
        return '/customer/orders'
    }

    // Availability notifications - customer goes to dashboard to see availability
    if (type === 'vendor_unavailable_lunch' || type === 'vendor_unavailable_dinner' || type === 'vendor_unavailable_full_day') {
        return '/customer'
    }

    // Default: no navigation
    return null
}

export function NotificationBell() {
    const router = useRouter()
    // const { role } = useAuth()
    const {
        notifications,
        unreadCount,
        isLoading,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
    } = useNotifications()

    const [isOpen, setIsOpen] = useState(false)
    const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set())

    // Fetch full list when dropdown opens
    useEffect(() => {
        if (isOpen) {
            fetchNotifications()
        }
    }, [isOpen, fetchNotifications])

    const handleOpenChange = (open: boolean) => {
        setIsOpen(open)
        if (open) {
            setDismissedIds(new Set())
        }
    }

    const handleNotificationClick = async (notification: Notification) => {
        // Mark as read if unread
        if (!notification.is_read) {
            await markAsRead(notification.id)
        }

        // Get navigation path
        const path = getNotificationPath(notification)

        if (path) {
            setIsOpen(false) // Close dropdown

            // Use replace if we're navigating to the same base route (e.g., /vendor to /vendor?tab=orders)
            // This ensures the URL updates and triggers the tab change
            const currentPath = window.location.pathname;
            const targetPath = path.split('?')[0];

            if (currentPath === targetPath) {
                // Same route, use replace to update query params
                router.replace(path);
            } else {
                // Different route, use push
                router.push(path);
            }
        }
    }

    const handleMarkAllAsRead = async (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        await markAllAsRead()
    }

    // Swipe-to-clear handler
    const SWIPE_THRESHOLD = 100 // px threshold to trigger dismiss

    const handleDragEnd = useCallback(async (notification: Notification, _event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        if (Math.abs(info.offset.x) > SWIPE_THRESHOLD && !notification.is_read) {
            // Swiped far enough — mark as read with animation
            setDismissedIds(prev => new Set(prev).add(notification.id))
            // Small delay to allow exit animation
            setTimeout(() => {
                markAsRead(notification.id)
            }, 300)
        }
    }, [markAsRead])

    return (
        <DropdownMenu open={isOpen} onOpenChange={handleOpenChange}>
            <DropdownMenuTrigger asChild>
                <div className="relative inline-block">
                    <Button variant="ghost" className="p-2 h-12 w-12 rounded-full relative">
                        <Bell className="h-8 w-8" />
                        {unreadCount > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 h-5 w-5 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center">
                                {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                        )}
                    </Button>
                </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-96 bg-[hsl(var(--card))] border-2 border-[hsl(var(--border))] shadow-xl p-0"
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30">
                    <DropdownMenuLabel className="text-base font-semibold text-[hsl(var(--foreground))] px-0">
                        Notifications
                        {unreadCount > 0 && (
                            <span className="ml-2 px-2 py-0.5 text-xs font-bold rounded-full bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))]">
                                {unreadCount}
                            </span>
                        )}
                    </DropdownMenuLabel>
                    {unreadCount > 0 && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs font-medium text-[hsl(var(--foreground))] hover:bg-[hsl(var(--primary))]/10 hover:text-[hsl(var(--primary))]"
                            onClick={handleMarkAllAsRead}
                        >
                            <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
                            Mark all read
                        </Button>
                    )}
                </div>

                {/* Notifications List */}
                <div className="max-h-[400px] overflow-y-auto">
                    {isLoading && notifications.length === 0 ? (
                        <div className="p-8 text-center">
                            <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[hsl(var(--primary))] border-t-transparent mb-2"></div>
                            <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Loading notifications...</p>
                        </div>
                    ) : notifications.length === 0 ? (
                        <div className="p-8 text-center">
                            <Bell className="h-10 w-10 mx-auto mb-3 text-[hsl(var(--muted-foreground))]" />
                            <p className="text-sm font-medium text-[hsl(var(--foreground))]">No notifications</p>
                            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">You&apos;re all caught up!</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-[hsl(var(--border))]">
                            <AnimatePresence mode="popLayout">
                                {notifications
                                    .filter(n => !dismissedIds.has(n.id))
                                    .map((notification) => (
                                        <motion.div
                                            key={notification.id}
                                            layout
                                            initial={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: -200, height: 0, marginTop: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }}
                                            transition={{ duration: 0.25, ease: 'easeOut' }}
                                            className="relative overflow-hidden"
                                        >
                                            {/* Swipe background indicator */}
                                            {!notification.is_read && (
                                                <div className="absolute inset-0 flex items-center justify-end px-4 bg-emerald-500/20">
                                                    <div className="flex items-center gap-1.5 text-emerald-600">
                                                        <CheckCheck className="h-4 w-4" />
                                                        <span className="text-xs font-semibold">Mark read</span>
                                                    </div>
                                                </div>
                                            )}

                                            <motion.div
                                                drag={!notification.is_read ? "x" : false}
                                                dragConstraints={{ left: -150, right: 0 }}
                                                dragElastic={0.1}
                                                onDragEnd={(_event, info) => handleDragEnd(notification, _event, info)}
                                                style={{ touchAction: 'pan-y' }}
                                                className={`relative px-4 py-3 cursor-pointer transition-colors duration-200 bg-[hsl(var(--card))] ${!notification.is_read
                                                    ? 'bg-[hsl(var(--primary))]/5 hover:bg-[hsl(var(--primary))]/10 border-l-4 border-l-[hsl(var(--primary))]'
                                                    : 'hover:bg-[hsl(var(--muted))]/30'
                                                    }`}
                                                onClick={() => handleNotificationClick(notification)}
                                            >
                                                <div className="flex items-start gap-3">
                                                    {/* Icon */}
                                                    <div className="shrink-0 mt-0.5">
                                                        {getNotificationIcon(notification.type, notification.is_critical)}
                                                    </div>

                                                    {/* Content */}
                                                    <div className="flex-1 min-w-0">
                                                        {notification.title && (
                                                            <p className={`text-sm font-semibold mb-1 ${!notification.is_read
                                                                ? 'text-[hsl(var(--foreground))]'
                                                                : 'text-[hsl(var(--foreground))]/80'
                                                                }`}>
                                                                {notification.title}
                                                            </p>
                                                        )}
                                                        <p className={`text-sm leading-relaxed ${!notification.is_read
                                                            ? 'text-[hsl(var(--foreground))] font-medium'
                                                            : 'text-[hsl(var(--foreground))]/70'
                                                            }`}>
                                                            {notification.message}
                                                        </p>
                                                        <div className="flex items-center gap-2 mt-2">
                                                            <span className={`text-xs font-medium ${!notification.is_read
                                                                ? 'text-[hsl(var(--primary))]'
                                                                : 'text-[hsl(var(--muted-foreground))]'
                                                                }`}>
                                                                {formatRelativeTime(notification.created_at)}
                                                            </span>
                                                            {notification.is_critical && (
                                                                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[hsl(var(--destructive))]/20 text-[hsl(var(--destructive))]">
                                                                    Critical
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Unread Indicator */}
                                                    {!notification.is_read && (
                                                        <div className="shrink-0 mt-1">
                                                            <span className="h-2.5 w-2.5 rounded-full bg-[hsl(var(--primary))] block"></span>
                                                        </div>
                                                    )}
                                                </div>
                                            </motion.div>
                                        </motion.div>
                                    ))}
                            </AnimatePresence>
                        </div>
                    )}
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
