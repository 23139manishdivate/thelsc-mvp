import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';

interface StatsCardProps {
    title: string;
    value: string | number;
    description?: string;
    icon: React.ReactNode;
    trend?: number; // Percentage growth
    trendLabel?: string;
    trendDirection?: 'up' | 'down' | 'neutral'; // Explicit direction override
}

export default function StatsCard({
    title,
    value,
    description,
    icon,
    trend,
    trendLabel,
    trendDirection
}: StatsCardProps) {
    // Determine trend color and icon
    let TrendIcon = Minus;
    let trendColor = 'text-muted-foreground';

    if (trend !== undefined) {
        if (trend > 0) {
            TrendIcon = ArrowUpRight;
            trendColor = 'text-green-500';
        } else if (trend < 0) {
            TrendIcon = ArrowDownRight;
            trendColor = 'text-red-500';
        }
    }

    // Override if direction is provided (e.g. for cancellation rate where down is good)
    if (trendDirection === 'up') {
        TrendIcon = ArrowUpRight;
        trendColor = 'text-green-500';
    } else if (trendDirection === 'down') {
        TrendIcon = ArrowDownRight;
        trendColor = 'text-red-500';
    } else if (trendDirection === 'neutral') {
        TrendIcon = Minus;
        trendColor = 'text-muted-foreground';
    }

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                <CardTitle className="text-sm font-medium">
                    {title}
                </CardTitle>
                {icon}
            </CardHeader>
            <CardContent className="p-4 pt-0">
                <div className="text-2xl font-bold">{value}</div>
                {(description || trend !== undefined) && (
                    <div className="flex flex-col items-start mt-1">
                        {trend !== undefined && (
                            <span className={`${trendColor} flex items-center font-medium text-xs whitespace-nowrap`}>
                                <TrendIcon className="w-3 h-3 mr-1" />
                                {Math.abs(trend)}%
                            </span>
                        )}
                        <span className="text-[10px] text-muted-foreground">{trendLabel || description}</span>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
