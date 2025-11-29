import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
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
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                    {title}
                </CardTitle>
                {icon}
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{value}</div>
                {(description || trend !== undefined) && (
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                        {trend !== undefined && (
                            <span className={`${trendColor} flex items-center font-medium`}>
                                <TrendIcon className="w-3 h-3 mr-1" />
                                {Math.abs(trend)}%
                            </span>
                        )}
                        <span>{trendLabel || description}</span>
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
