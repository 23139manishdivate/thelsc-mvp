"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, CheckCheck, AlertTriangle } from 'lucide-react'
import Button from '@/components/ui/button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useNotifications } from '@/contexts/NotificationContext'
import { useAuth } from '@/contexts/AuthContext'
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
    if (isCritical || CRITICAL_TYPES.includes(type)) {
        return <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0" />
    }
    return null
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
const getNotificationPath = (notification: Notification, role: string | null): string | null => {
    const { type, data } = notification
    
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
    const { role } = useAuth()
    const {
        notifications,
        unreadCount,
        isLoading,
        fetchNotifications,
        markAsRead,
        markAllAsRead,
    } = useNotifications()
    
    const [isOpen, setIsOpen] = useState(false)

    // Fetch full list when dropdown opens
    useEffect(() => {
        if (isOpen) {
            fetchNotifications()
        }
    }, [isOpen, fetchNotifications])

    const handleMarkAsRead = async (id: string) => {
        await markAsRead(id)
    }

    const handleNotificationClick = async (notification: Notification) => {
        // Mark as read if unread
        if (!notification.is_read) {
            await markAsRead(notification.id)
        }
        
        // Get navigation path
        const path = getNotificationPath(notification, role)
        
        if (path) {
            setIsOpen(false) // Close dropdown
            router.push(path)
        }
    }

    const handleMarkAllAsRead = async (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        await markAllAsRead()
    }

    return (
        <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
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
            <DropdownMenuContent align="end" className="w-80">
                <div className="flex items-center justify-between px-2">
                    <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                    {unreadCount > 0 && (
                        <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-muted-foreground hover:text-foreground"
                            onClick={handleMarkAllAsRead}
                        >
                            <CheckCheck className="h-3.5 w-3.5 mr-1" />
                            Mark all read
                        </Button>
                    )}
                </div>
                <DropdownMenuSeparator />
                <div className="max-h-[350px] overflow-y-auto">
                    {isLoading && notifications.length === 0 ? (
                        <div className="p-4 text-center text-sm text-muted-foreground">
                            Loading...
                        </div>
                    ) : notifications.length === 0 ? (
                        <div className="p-4 text-center text-sm text-muted-foreground">
                            No notifications
                        </div>
                    ) : (
                        notifications.map((notification) => (
                            <DropdownMenuItem
                                key={notification.id}
                                className={`flex flex-col items-start gap-1 p-3 cursor-pointer border-b last:border-b-0 ${
                                    !notification.is_read ? 'bg-muted/50' : ''
                                }`}
                                onClick={() => handleNotificationClick(notification)}
                            >
                                <div className="flex w-full items-start gap-2">
                                    {getNotificationIcon(notification.type, notification.is_critical)}
                                    <div className="flex-1 min-w-0">
                                        {notification.title && (
                                            <p className={`text-sm font-medium truncate ${
                                                !notification.is_read ? 'text-foreground' : 'text-muted-foreground'
                                            }`}>
                                                {notification.title}
                                            </p>
                                        )}
                                        <p className={`text-sm ${
                                            !notification.is_read ? 'font-medium' : 'text-muted-foreground'
                                        } ${notification.title ? 'text-muted-foreground' : ''}`}>
                                            {notification.message}
                                        </p>
                                    </div>
                                    {!notification.is_read && (
                                        <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0 mt-1.5" />
                                    )}
                                </div>
                                <span className="text-xs text-muted-foreground pl-6">
                                    {formatRelativeTime(notification.created_at)}
                                </span>
                            </DropdownMenuItem>
                        ))
                    )}
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
