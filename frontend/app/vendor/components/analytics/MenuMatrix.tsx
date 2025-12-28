import React, { useEffect, useState } from 'react';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList, ReferenceLine, Label } from 'recharts';
import api from '@/lib/api';
import { MenuMatrixItem } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetDescription } from '@/components/ui/sheet';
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
            <Sheet>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        Menu Engineering Matrix
                        <SheetTrigger asChild>
                            <button className="focus:outline-none hover:text-primary transition-colors">
                                <Info className="h-4 w-4 text-muted-foreground" />
                            </button>
                        </SheetTrigger>
                    </CardTitle>
                    <CardDescription>
                        Analyze your menu items based on popularity and profitability.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="h-[250px] md:h-[400px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                                <CartesianGrid />
                                <XAxis
                                    type="number"
                                    dataKey="quantity_sold"
                                    name="Quantity Sold"
                                    unit=" orders"
                                    label={{ value: 'Popularity', position: 'bottom', offset: 0, fontSize: 12, fill: '#e4e4e7' }}
                                    fontSize={10}
                                    tick={{ fill: '#e4e4e7' }}
                                    axisLine={{ stroke: '#e4e4e7' }}
                                    tickLine={{ stroke: '#e4e4e7' }}
                                />
                                <YAxis
                                    type="number"
                                    dataKey="price"
                                    name="Price"
                                    unit="₹"
                                    label={{ value: 'Profitability', angle: -90, position: 'left', fontSize: 12, fill: '#e4e4e7' }}
                                    fontSize={10}
                                    tick={{ fill: '#e4e4e7' }}
                                    axisLine={{ stroke: '#e4e4e7' }}
                                    tickLine={{ stroke: '#e4e4e7' }}
                                />
                                <Tooltip cursor={{ strokeDasharray: '3 3' }} />

                                {/* Quadrant Lines */}
                                <ReferenceLine x={avgSales} stroke="red" strokeDasharray="3 3">
                                    <Label value="Avg Vol" position="insideTopRight" fontSize={10} fill="#e4e4e7" />
                                </ReferenceLine>
                                <ReferenceLine y={avgPrice} stroke="red" strokeDasharray="3 3">
                                    <Label value="Avg Price" position="insideTopRight" fontSize={10} fill="#e4e4e7" />
                                </ReferenceLine>

                                <Scatter name="Menu Items" data={data} fill="#8884d8">
                                    {data.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={getColor(entry.quadrant)} />
                                    ))}
                                </Scatter>
                            </ScatterChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="grid grid-cols-1 gap-2 mt-4 text-xs text-left w-full pl-2">
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0"></div>
                            <span>Winners: High Vol, High Price</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></div>
                            <span>Staples: High Vol, Low Price</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500 shrink-0"></div>
                            <span>Hidden Gems: Low Vol, High Price</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0"></div>
                            <span>Slow Movers: Low Vol, Low Price</span>
                        </div>
                    </div>
                </CardContent>

                <SheetContent side="bottom" className="h-[80vh] overflow-y-auto rounded-t-xl">
                    <SheetHeader>
                        <SheetTitle>Understanding Menu Engineering</SheetTitle>
                        <SheetDescription>
                            This matrix analyzes your menu items by comparing them against your store's average popularity (sales volume) and profitability (price).
                        </SheetDescription>
                    </SheetHeader>

                    <div className="space-y-6 mt-6">
                        <div className="bg-muted/50 p-4 rounded-lg">
                            <h4 className="font-semibold mb-2">The Benchmarks</h4>
                            <ul className="text-sm space-y-2 text-muted-foreground">
                                <li className="flex justify-between">
                                    <span>Avg. Sales Volume:</span>
                                    <span className="font-medium text-foreground">{avgSales.toFixed(1)} orders</span>
                                </li>
                                <li className="flex justify-between">
                                    <span>Avg. Price:</span>
                                    <span className="font-medium text-foreground">₹{avgPrice.toFixed(0)}</span>
                                </li>
                            </ul>
                            <p className="text-xs text-muted-foreground mt-3">
                                Detailed insights are derived by comparing each item to these averages.
                            </p>
                        </div>

                        <div className="space-y-4">
                            <div className="flex gap-3">
                                <div className="w-3 h-3 mt-1 rounded-full bg-green-500 shrink-0" />
                                <div>
                                    <h4 className="font-semibold text-sm">Winners (High Vol, High Price)</h4>
                                    <p className="text-sm text-muted-foreground">
                                        Your best items. They sell well and have good margins.
                                        <br />
                                        <span className="text-green-600 font-medium text-xs">Action: Maintain quality and promote heavily.</span>
                                    </p>
                                </div>
                            </div>

                            <div className="flex gap-3">
                                <div className="w-3 h-3 mt-1 rounded-full bg-blue-500 shrink-0" />
                                <div>
                                    <h4 className="font-semibold text-sm">Staples (High Vol, Low Price)</h4>
                                    <p className="text-sm text-muted-foreground">
                                        Popular but low margin. They bring people in (`Cash Cows`).
                                        <br />
                                        <span className="text-blue-600 font-medium text-xs">Action: Consider small price increases or bundle with high-margin extras.</span>
                                    </p>
                                </div>
                            </div>

                            <div className="flex gap-3">
                                <div className="w-3 h-3 mt-1 rounded-full bg-yellow-500 shrink-0" />
                                <div>
                                    <h4 className="font-semibold text-sm">Hidden Gems (Low Vol, High Price)</h4>
                                    <p className="text-sm text-muted-foreground">
                                        High profit but low sales (`Puzzles`).
                                        <br />
                                        <span className="text-yellow-600 font-medium text-xs">Action: Increase visibility, check pricing, or run descriptions tests.</span>
                                    </p>
                                </div>
                            </div>

                            <div className="flex gap-3">
                                <div className="w-3 h-3 mt-1 rounded-full bg-red-500 shrink-0" />
                                <div>
                                    <h4 className="font-semibold text-sm">Slow Movers (Low Vol, Low Price)</h4>
                                    <p className="text-sm text-muted-foreground">
                                        Low popularity and low margin (`Dogs`).
                                        <br />
                                        <span className="text-red-500 font-medium text-xs">Action: Re-invent the recipe or consider removing to simplify operations.</span>
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>
        </Card>
    );
}
