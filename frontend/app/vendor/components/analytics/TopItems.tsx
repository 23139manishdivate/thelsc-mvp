import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { MenuMatrixItem } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Trophy, TrendingUp, DollarSign } from 'lucide-react';
import Badge from '@/components/ui/badge';

export default function TopItems() {
    const [items, setItems] = useState<MenuMatrixItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const result = await api.vendor.getMenuMatrix();
            // Sort by quantity sold descending
            const sorted = result.sort((a, b) => b.quantity_sold - a.quantity_sold).slice(0, 5);
            setItems(sorted);
        } catch (error) {
            console.error('Error loading top items:', error);
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoading) return <div className="h-48 flex items-center justify-center">Loading top items...</div>;
    if (items.length === 0) return null;

    const maxSales = Math.max(...items.map(i => i.quantity_sold));

    return (
        <Card className="h-full">
            <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Trophy className="h-4 w-4 text-yellow-500" />
                        Top Performing Items
                    </CardTitle>
                </div>
                <CardDescription>
                    Best selling items by volume.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 pt-2">
                    {items.map((item, index) => (
                        <div key={item.id} className="relative pb-3">
                            <div className="flex items-center justify-between mb-1 z-10 relative">
                                <div className="flex items-center gap-3">
                                    <div className={`
                                        w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ring-1 ring-inset
                                        ${index === 0 ? 'bg-yellow-500/10 text-yellow-500 ring-yellow-500/20' :
                                            index === 1 ? 'bg-slate-400/10 text-slate-400 ring-slate-400/20' :
                                                index === 2 ? 'bg-orange-500/10 text-orange-500 ring-orange-500/20' : 'bg-muted text-muted-foreground ring-border'}
                                    `}>
                                        {index + 1}
                                    </div>
                                    <div>
                                        <p className="font-medium text-sm leading-none">{item.name}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-[10px] text-muted-foreground">₹{item.price}</span>
                                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${item.quadrant === 'Star' ? 'bg-green-100 text-green-700' :
                                                item.quadrant === 'Cash Cow' ? 'bg-blue-100 text-blue-700' :
                                                    item.quadrant === 'Puzzle' ? 'bg-yellow-100 text-yellow-700' :
                                                        'bg-red-100 text-red-700'
                                                }`}>
                                                {
                                                    item.quadrant === 'Star' ? 'Winner' :
                                                        item.quadrant === 'Cash Cow' ? 'Staple' :
                                                            item.quadrant === 'Puzzle' ? 'Hidden Gem' :
                                                                'Slow Mover'
                                                }
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <span className="font-bold text-sm block">{item.quantity_sold}</span>
                                    <span className="text-[10px] text-muted-foreground">Sold</span>
                                </div>
                            </div>
                            {/* Progress Bar Background */}
                            <div className="absolute bottom-0 left-0 h-1 bg-muted rounded-full w-full mt-1 overflow-hidden">
                                <div
                                    className="h-full bg-primary/20 rounded-full"
                                    style={{ width: `${(item.quantity_sold / maxSales) * 100}%` }}
                                ></div>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}
