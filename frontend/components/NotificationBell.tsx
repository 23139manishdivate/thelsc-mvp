"use client"

import { useState, useEffect } from 'react'
import { Bell } from 'lucide-react'
import Button from '@/components/ui/Button'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { toast } from 'sonner'
import axios from 'axios'

interface Notification {
    id: string
    message: string
    is_read: boolean
    created_at: string
    type: string
}

export function NotificationBell() {
    const [notifications, setNotifications] = useState<Notification[]>([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [isOpen, setIsOpen] = useState(false)

    const fetchNotifications = async () => {
        try {
            const token = localStorage.getItem('token')
            if (!token) return

            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
            const response = await axios.get(`${apiUrl}/notifications/`, {
                headers: { Authorization: `Bearer ${token}` }
            })

            const newNotifications: Notification[] = response.data

            const unread = newNotifications.filter(n => !n.is_read).length
            setUnreadCount(unread)
            setNotifications(newNotifications)

        } catch (error) {
            console.error('Failed to fetch notifications', error)
        }
    }

    // Poll for notifications every 30 seconds
    useEffect(() => {
        fetchNotifications()
        const interval = setInterval(fetchNotifications, 30000)
        return () => clearInterval(interval)
    }, [])

    const markAsRead = async (id: string) => {
        try {
            const token = localStorage.getItem('token')
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
            await axios.put(`${apiUrl}/notifications/${id}/read`, {}, {
                headers: { Authorization: `Bearer ${token}` }
            })

            // Update local state
            setNotifications(prev => prev.map(n =>
                n.id === id ? { ...n, is_read: true } : n
            ))
            setUnreadCount(prev => Math.max(0, prev - 1))
        } catch (error) {
            console.error('Failed to mark notification as read', error)
        }
    }

    return (
        <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
            <DropdownMenuTrigger asChild>
                <div className="relative inline-block">
                    <Button variant="ghost" className="p-2 h-9 w-9 rounded-full relative">
                        <Bell className="h-5 w-5" />
                        {unreadCount > 0 && (
                            <span className="absolute top-0 right-0 h-4 w-4 rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center">
                                {unreadCount}
                            </span>
                        )}
                    </Button>
                </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="h-[300px] overflow-y-auto">
                    {notifications.length === 0 ? (
                        <div className="p-4 text-center text-sm text-muted-foreground">
                            No notifications
                        </div>
                    ) : (
                        notifications.map((notification) => (
                            <DropdownMenuItem
                                key={notification.id}
                                className={`flex flex-col items-start gap-1 p-3 cursor-pointer ${!notification.is_read ? 'bg-muted/50' : ''}`}
                                onClick={() => !notification.is_read && markAsRead(notification.id)}
                            >
                                <div className="flex w-full justify-between gap-2">
                                    <span className={`text-sm ${!notification.is_read ? 'font-semibold' : ''}`}>
                                        {notification.message}
                                    </span>
                                    {!notification.is_read && (
                                        <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0 mt-1" />
                                    )}
                                </div>
                                <span className="text-xs text-muted-foreground">
                                    {new Date(notification.created_at).toLocaleString()}
                                </span>
                            </DropdownMenuItem>
                        ))
                    )}
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
