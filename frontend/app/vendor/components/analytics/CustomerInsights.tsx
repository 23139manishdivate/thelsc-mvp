import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import { CustomerInsight } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Badge from '@/components/ui/Badge';
import { AlertTriangle, Award, UserCheck, UserX } from 'lucide-react';

export default function CustomerInsights() {
    const [insights, setInsights] = useState<CustomerInsight[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const data = await api.vendor.getCustomerInsights();
            setInsights(data);
        } catch (error) {
            console.error('Error loading customer insights:', error);
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoading) return <div className="h-48 flex items-center justify-center">Loading insights...</div>;

    const atRisk = insights.filter(c => c.status === 'At Risk');
    const loyal = insights.filter(c => c.loyalty_tier === 'Gold' || c.loyalty_tier === 'Silver');

    return (
        <div className="grid gap-4 md:grid-cols-2">
            {/* Missing Regulars / At Risk */}
            <Card className="border-l-4 border-l-yellow-500">
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-yellow-500" />
                            Missing Regulars
                        </CardTitle>
                        <Badge variant="secondary" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                            {atRisk.length} At Risk
                        </Badge>
                    </div>
                    <CardDescription>
                        Default customers who haven't ordered in 3-7 days.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {atRisk.length === 0 ? (
                            <p className="text-sm text-muted-foreground italic">No customers at risk! Great job.</p>
                        ) : (
                            atRisk.slice(0, 5).map(customer => (
                                <div key={customer.customer_id} className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-8 w-8">
                                            <AvatarFallback>{customer.name.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="text-sm font-medium">{customer.name}</p>
                                            <p className="text-xs text-muted-foreground">Last order: {customer.days_since_last_order} days ago</p>
                                        </div>
                                    </div>
                                    <Badge variant="secondary" className="text-xs">
                                        {customer.total_orders} Orders
                                    </Badge>
                                </div>
                            ))
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Top Loyal Customers */}
            <Card className="border-l-4 border-l-purple-500">
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                            <Award className="h-5 w-5 text-purple-500" />
                            Top Loyal Customers
                        </CardTitle>
                        <Badge variant="secondary" className="bg-purple-50 text-purple-700 border-purple-200">
                            {loyal.length} VIPs
                        </Badge>
                    </div>
                    <CardDescription>
                        Your most consistent customers (Gold & Silver).
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {loyal.length === 0 ? (
                            <p className="text-sm text-muted-foreground italic">Keep serving great food to build loyalty!</p>
                        ) : (
                            loyal.sort((a, b) => b.total_orders - a.total_orders).slice(0, 5).map(customer => (
                                <div key={customer.customer_id} className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${customer.loyalty_tier === 'Gold' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'
                                            }`}>
                                            {customer.loyalty_tier === 'Gold' ? 'G' : 'S'}
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium">{customer.name}</p>
                                            <p className="text-xs text-muted-foreground">Total Spend: ₹{customer.total_spend}</p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-bold">{customer.total_orders}</p>
                                        <p className="text-[10px] text-muted-foreground uppercase">Orders</p>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
