'use client';

import React from 'react';
import { Phone, Star } from 'lucide-react';
import type { VendorCustomerDirectoryItem } from '@/src/types';

interface CustomerCardProps {
    customer: VendorCustomerDirectoryItem;
    onClick: (customer: VendorCustomerDirectoryItem) => void;
    animationDelay?: number;
}

export function CustomerCard({ customer, onClick, animationDelay = 0 }: CustomerCardProps) {
    return (
        <div
            style={{ animationDelay: `${animationDelay}ms` }}
            onClick={() => onClick(customer)}
            className="
        group relative overflow-hidden bg-linear-to-br from-zinc-900 to-black border border-zinc-800 rounded-xl p-5 md:p-6
        hover:border-zinc-700 hover:shadow-lg hover:-translate-y-0.5
        transition-all duration-300 cursor-pointer animate-fade-in flex flex-col justify-between
      "
        >
            <div className="relative z-10">
                <div className="flex justify-between items-start mb-6">
                    <div className="flex items-center gap-4">
                        {/* Avatar */}
                        <div className={`
              w-12 h-12 rounded-xl flex items-center justify-center text-lg font-bold shadow-sm
              ${customer.is_subscriber
                                ? 'bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/20'
                                : 'bg-zinc-800 text-zinc-300 ring-1 ring-zinc-700/50'
                            }
            `}>
                            {customer.is_subscriber
                                ? <Star className="w-5 h-5 fill-current" />
                                : customer.customer_name.charAt(0).toUpperCase()}
                        </div>

                        <div>
                            <h3 className="font-semibold text-base text-zinc-100 transition-colors line-clamp-1 mb-0.5">
                                {customer.customer_name}
                            </h3>
                            <p className="text-sm text-zinc-400 gap-1.5 flex items-center">
                                <Phone className="w-3.5 h-3.5" />
                                {customer.customer_phone || 'No Phone'}
                            </p>
                        </div>
                    </div>

                    {customer.is_subscriber && (
                        <div className="bg-amber-500/10 text-amber-500 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider border border-amber-500/20">
                            Sub
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-between py-4 border-t border-zinc-800/60">
                    <div className="flex-1 pr-4 border-r border-zinc-800/60">
                        <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-1">Total Spend</p>
                        <p className="text-lg font-bold text-zinc-100 tabular-nums">
                            ₹{Number(customer.total_billing).toLocaleString('en-IN')}
                        </p>
                    </div>
                    <div className="flex-1 pl-4 text-right">
                        <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold mb-1">Last Order</p>
                        <p className="text-sm font-medium text-zinc-300">
                            {customer.last_order_date
                                ? new Date(customer.last_order_date).toLocaleDateString('en-IN', {
                                    day: 'numeric', month: 'short'
                                })
                                : 'Never'
                            }
                        </p>
                    </div>
                </div>
            </div>

            <div className="relative z-10 pt-2 flex items-center justify-between text-xs font-medium text-zinc-500 transition-colors">
                <span>{customer.order_count} Orders total</span>
                <span className="flex items-center gap-1 group-hover:text-zinc-300 transition-colors">
                    View History <span className="text-base leading-none">→</span>
                </span>
            </div>
        </div>
    );
}
