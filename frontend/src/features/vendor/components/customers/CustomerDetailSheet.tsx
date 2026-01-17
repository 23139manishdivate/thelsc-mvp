'use client';

import React from 'react';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Phone,
  ShoppingBag,
  Star,
  Clock,
  IndianRupee,
  Check,
  X
} from 'lucide-react';
import type { VendorCustomerDirectoryItem, Order } from '@/src/types';

interface CustomerDetailSheetProps {
  customer: VendorCustomerDirectoryItem | null;
  orders: Order[];
  isOpen: boolean;
  isLoadingOrders: boolean;
  onClose: () => void;
}

export function CustomerDetailSheet({ 
  customer, 
  orders, 
  isOpen, 
  isLoadingOrders, 
  onClose 
}: CustomerDetailSheetProps) {
  if (!customer) return null;

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent className="w-full sm:max-w-xl border-l border-white/10 bg-[#09090b] text-white p-0 sm:p-0 overflow-hidden flex flex-col h-full shadow-2xl">
        <>
          {/* Header Section */}
          <div className="relative bg-[#09090b] border-b border-white/10 p-5 md:p-6 z-10">
            {/* Close Button */}
            <button
              onClick={onClose}
              className="absolute top-2 right-2 md:top-4 md:right-4 p-2 text-zinc-400 hover:text-white bg-black/20 hover:bg-white/10 rounded-full transition-colors z-50 backdrop-blur-sm border border-white/5"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Ambient Background */}
            <div 
              className={`absolute inset-0 opacity-10 ${customer.is_subscriber ? 'bg-amber-500' : 'bg-primary'}`} 
              style={{ filter: 'blur(60px)' }} 
            />

            <div className="relative z-20 flex items-start justify-between gap-5">
              <div className="flex items-center gap-5">
                <div className={`
                  w-14 h-14 rounded-xl flex items-center justify-center text-xl font-bold shadow-2xl
                  ${customer.is_subscriber
                    ? 'bg-linear-to-br from-amber-400 to-orange-600 text-white'
                    : 'bg-linear-to-br from-emerald-500 to-teal-700 text-white'
                  }
                `}>
                  {customer.customer_name.charAt(0).toUpperCase()}
                </div>
                <div className="pt-0.5">
                  <SheetTitle className="text-xl font-bold text-white mb-0.5">
                    {customer.customer_name}
                  </SheetTitle>
                  <p className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
                    <Phone className="w-3.5 h-3.5" />
                    {customer.customer_phone || 'No Phone Registered'}
                  </p>
                </div>
              </div>

              {customer.is_subscriber && (
                <div className="flex items-center gap-1.5 bg-amber-500/10 text-amber-500 px-2.5 py-1 rounded-full text-[10px] font-bold border border-amber-500/20 whitespace-nowrap">
                  <Star className="w-3 h-3 fill-current" />
                  SUBSCRIBER
                </div>
              )}
            </div>

            {/* Key Metrics Cards */}
            <div className="grid grid-cols-2 gap-3 mt-6">
              <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="p-1.5 rounded-md bg-emerald-500/20 text-emerald-500">
                    <IndianRupee className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Lifetime Value</span>
                </div>
                <p className="text-xl font-bold text-white tabular-nums tracking-tight">
                  ₹{Number(customer.total_billing).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-lg p-3 hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="p-1.5 rounded-md bg-blue-500/20 text-blue-500">
                    <ShoppingBag className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total Orders</span>
                </div>
                <p className="text-xl font-bold text-white tabular-nums tracking-tight">
                  {customer.order_count}
                </p>
              </div>
            </div>
          </div>

          {/* Scrollable Order History */}
          <div className="flex-1 overflow-y-auto p-5 md:p-6 bg-[#09090b]">
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-2 ml-1">
              <Clock className="w-3.5 h-3.5" />
              Recent Activity
            </h3>

            {isLoadingOrders ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-zinc-900 border border-zinc-800 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-20 border border-dashed border-zinc-800 rounded-2xl bg-zinc-900/30">
                <div className="bg-zinc-800 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3">
                  <ShoppingBag className="w-6 h-6 text-zinc-500" />
                </div>
                <p className="text-zinc-400 font-medium text-sm">No order history available</p>
              </div>
            ) : (
              <div className="relative space-y-4 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-[2px] before:bg-zinc-800">
                {orders.map((order) => (
                  <OrderHistoryItem key={order.id} order={order} />
                ))}
              </div>
            )}
          </div>
        </>
      </SheetContent>
    </Sheet>
  );
}

function OrderHistoryItem({ order }: { order: Order }) {
  return (
    <div className="relative pl-8 group">
      {/* Timeline Dot */}
      <div className={`
        absolute left-0 top-3 w-8 h-8 rounded-full border-4 border-[#09090b] flex items-center justify-center z-10
        ${order.status === 'delivered' ? 'bg-emerald-500 text-white' : 'bg-zinc-700 text-zinc-400'}
      `}>
        {order.status === 'delivered' ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
      </div>

      <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-3 md:p-4 hover:border-zinc-700 hover:bg-zinc-900 transition-all shadow-sm">
        <div className="flex justify-between items-start mb-3 pb-3 border-b border-zinc-800/50">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <span className={`
                text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded
                ${order.status === 'delivered' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                  order.status.includes('cancel') ? 'bg-red-500/10 text-red-500 border border-red-500/20' :
                    'bg-blue-500/10 text-blue-500 border border-blue-500/20'}
              `}>
                {order.status.replace(/_/g, ' ')}
              </span>
              <span className="text-zinc-500 font-mono text-[10px]">#{order.id.slice(0, 8)}</span>
            </div>
            <p className="text-xs text-zinc-400 font-medium ml-0.5">
              {new Date(order.order_date).toLocaleDateString('en-IN', {
                weekday: 'long',
                year: 'numeric',
                month: 'short',
                day: 'numeric'
              })}
            </p>
          </div>
          <p className="text-base font-bold text-white tabular-nums">
            ₹{Number(order.total_amount).toFixed(0)}
          </p>
        </div>

        <div className="space-y-1.5">
          {order.items.map((item) => (
            <div key={item.id} className="text-xs flex justify-between items-center py-0.5">
              <span className="text-zinc-300 font-medium flex items-center gap-2">
                <span className="bg-zinc-800 text-zinc-400 text-[9px] font-bold px-1.5 py-0.5 rounded ml-1 min-w-[20px] text-center">
                  {item.quantity}x
                </span>
                {item.item_name}
              </span>
              <span className="text-zinc-500 tabular-nums">₹{Number(item.price_at_time) * item.quantity}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
