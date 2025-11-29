import React, { useEffect, useState } from 'react';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList, ReferenceLine, Label } from 'recharts';
import api from '@/lib/api';
import { MenuMatrixItem } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Info } from 'lucide-react';

export default function MenuMatrix() {
    const [data, setData] = useState<MenuMatrixItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const result = await api.vendor.getMenuMatrix();
            setData(result);
        } catch (error) {
            console.error('Error loading menu matrix:', error);
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoading) return <div className="h-48 flex items-center justify-center">Loading menu analysis...</div>;
    if (data.length === 0) return null;

    // Calculate averages for quadrants
    const avgPrice = data.reduce((sum, item) => sum + Number(item.price), 0) / data.length;
    const avgSales = data.reduce((sum, item) => sum + item.quantity_sold, 0) / data.length;

    const getColor = (quadrant: string) => {
        switch (quadrant) {
            case 'Star': return '#22c55e'; // Green
            case 'Cash Cow': return '#3b82f6'; // Blue
            case 'Puzzle': return '#eab308'; // Yellow
            case 'Dog': return '#ef4444'; // Red
            default: return '#8884d8';
        }
    };

    return (
        <Card className="col-span-full">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    Menu Engineering Matrix
                    <Info className="h-4 w-4 text-muted-foreground" />
                </CardTitle>
                <CardDescription>
                    Analyze your menu items based on popularity and profitability.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="h-[400px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                            <CartesianGrid />
                            <XAxis
                                type="number"
                                dataKey="quantity_sold"
                                name="Quantity Sold"
                                unit=" orders"
                                label={{ value: 'Popularity (Sales Volume)', position: 'bottom', offset: 0 }}
                            />
                            <YAxis
                                type="number"
                                dataKey="price"
                                name="Price"
                                unit="₹"
                                label={{ value: 'Profitability (Price)', angle: -90, position: 'left' }}
                            />
                            <Tooltip cursor={{ strokeDasharray: '3 3' }} />

                            {/* Quadrant Lines */}
                            <ReferenceLine x={avgSales} stroke="red" strokeDasharray="3 3">
                                <Label value="Avg Volume" position="insideTopRight" />
                            </ReferenceLine>
                            <ReferenceLine y={avgPrice} stroke="red" strokeDasharray="3 3">
                                <Label value="Avg Price" position="insideTopRight" />
                            </ReferenceLine>

                            <Scatter name="Menu Items" data={data} fill="#8884d8">
                                {data.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={getColor(entry.quadrant)} />
                                ))}
                                <LabelList dataKey="name" position="top" />
                            </Scatter>
                        </ScatterChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex justify-center gap-6 mt-4 text-sm">
                    <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-green-500"></div>
                        <span>(High Sales, High Price)</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                        <span>(High Sales, Low Price)</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                        <span>(Low Sales, High Price)</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full bg-red-500"></div>
                        <span>(Low Sales, Low Price)</span>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
