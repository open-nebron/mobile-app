import * as React from 'react';
import { ScrollView, Text, View } from 'react-native';

export function DeltaBadge({ pct }: { pct?: number }) {
  if (pct === undefined || !Number.isFinite(pct)) return null;
  const positive = pct >= 0;
  return (
    <View
      className={`rounded-full px-2 py-0.5 ${
        positive ? 'bg-emerald-500/15' : 'bg-red-500/15'
      }`}
    >
      <Text
        className={`text-[10px] font-bold ${
          positive ? 'text-emerald-500' : 'text-red-500'
        }`}
      >
        {positive ? `+${pct}%` : `${pct}%`}
      </Text>
    </View>
  );
}

export interface DailyChartBar {
  label: string;
  value: number;
  secondaryValue?: number;
}

export function DailyBarChart({
  title,
  subtitle,
  data,
  primaryColor = '#3b82f6',
  secondaryColor = '#71717a',
  badgeText,
  legendPrimary,
  legendSecondary,
}: {
  title: string;
  subtitle?: string;
  data: DailyChartBar[];
  primaryColor?: string;
  secondaryColor?: string;
  badgeText?: string | null;
  legendPrimary?: string;
  legendSecondary?: string;
}) {
  const maxVal = React.useMemo(() => {
    let max = 1;
    for (const d of data) {
      if (d.value > max) max = d.value;
      if ((d.secondaryValue || 0) > max) max = d.secondaryValue || 0;
    }
    return max;
  }, [data]);

  const points = data.slice(-14);

  return (
    <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4 gap-3">
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {title}
          </Text>
          {subtitle ? (
            <Text className="text-[11px] text-zinc-500 mt-0.5">{subtitle}</Text>
          ) : null}
        </View>
        {badgeText ? (
          <View className="rounded-full bg-zinc-200/80 dark:bg-zinc-800 px-2.5 py-0.5">
            <Text className="text-[10px] font-medium text-zinc-700 dark:text-zinc-300 capitalize">
              {badgeText}
            </Text>
          </View>
        ) : null}
      </View>

      {points.length === 0 ? (
        <View className="py-8 items-center">
          <Text className="text-xs text-zinc-500">No daily data recorded yet.</Text>
        </View>
      ) : (
        <>
          <View className="h-28 flex-row items-end gap-1.5 pt-2">
            {points.map((pt, idx) => {
              const h1 = Math.max(4, Math.round((pt.value / maxVal) * 90));
              const hasSec = pt.secondaryValue !== undefined;
              const h2 = hasSec
                ? Math.max(4, Math.round(((pt.secondaryValue || 0) / maxVal) * 90))
                : 0;
              return (
                <View key={`${pt.label}-${idx}`} className="flex-1 items-center justify-end">
                  <View className="w-full flex-row items-end justify-center gap-0.5">
                    <View
                      style={{ height: h1, backgroundColor: primaryColor }}
                      className="flex-1 max-w-[10px] rounded-t-md"
                    />
                    {hasSec ? (
                      <View
                        style={{ height: h2, backgroundColor: secondaryColor }}
                        className="flex-1 max-w-[10px] rounded-t-md opacity-70"
                      />
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
          <View className="flex-row items-center justify-between pt-1">
            <Text className="text-[10px] text-zinc-500">{points[0]?.label}</Text>
            {points.length > 2 ? (
              <Text className="text-[10px] text-zinc-500">
                {points[Math.floor(points.length / 2)]?.label}
              </Text>
            ) : null}
            <Text className="text-[10px] text-zinc-500">
              {points[points.length - 1]?.label}
            </Text>
          </View>

          {legendPrimary || legendSecondary ? (
            <View className="flex-row items-center gap-4 pt-1">
              {legendPrimary ? (
                <View className="flex-row items-center gap-1.5">
                  <View
                    style={{ backgroundColor: primaryColor }}
                    className="w-2.5 h-2.5 rounded-full"
                  />
                  <Text className="text-[11px] text-zinc-500">{legendPrimary}</Text>
                </View>
              ) : null}
              {legendSecondary ? (
                <View className="flex-row items-center gap-1.5">
                  <View
                    style={{ backgroundColor: secondaryColor }}
                    className="w-2.5 h-2.5 rounded-full opacity-70"
                  />
                  <Text className="text-[11px] text-zinc-500">{legendSecondary}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function ActivityHeatmapGrid({
  matrix,
  topHours,
  recommendation,
}: {
  matrix?: number[][];
  topHours?: number[];
  recommendation?: string;
}) {
  const safeMatrix = React.useMemo(() => {
    if (Array.isArray(matrix) && matrix.length === 7) return matrix;
    return Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  }, [matrix]);

  const maxCell = React.useMemo(() => {
    let m = 1;
    for (const row of safeMatrix) {
      for (const cell of row) {
        if (cell > m) m = cell;
      }
    }
    return m;
  }, [safeMatrix]);

  return (
    <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4 gap-3">
      <View className="gap-1">
        <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Best Time to Post (UTC)
        </Text>
        <Text className="text-[11px] text-zinc-500">
          {recommendation || 'Hourly audience and interaction density across 7 days'}
        </Text>
      </View>

      {topHours && topHours.length > 0 ? (
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text className="text-[11px] text-zinc-500 mr-1">Peak hours:</Text>
          {topHours.slice(0, 3).map((h) => (
            <View key={h} className="rounded-full bg-zinc-200 dark:bg-zinc-800 px-2.5 py-0.5">
              <Text className="text-[10px] font-semibold text-zinc-900 dark:text-zinc-100">
                {String(h).padStart(2, '0')}:00
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="gap-1">
          {safeMatrix.map((row, dayIdx) => (
            <View key={dayIdx} className="flex-row items-center gap-1">
              <Text className="w-7 text-[10px] text-zinc-500">{DAY_LABELS[dayIdx] || ''}</Text>
              {row.slice(0, 24).map((val, hrIdx) => {
                const intensity = val === 0 ? 0 : Math.min(1, Math.max(0.22, val / maxCell));
                return (
                  <View
                    key={hrIdx}
                    style={{
                      opacity: val === 0 ? 0.14 : intensity,
                      backgroundColor: val === 0 ? '#71717a' : '#3b82f6',
                    }}
                    className="w-3 h-3 rounded-[3px]"
                  />
                );
              })}
            </View>
          ))}
          <View className="flex-row items-center gap-1 pl-8 pt-0.5">
            {[0, 6, 12, 18].map((h) => (
              <Text key={h} style={{ width: 6 * 15 }} className="text-[9px] text-zinc-500">
                {String(h).padStart(2, '0')}h
              </Text>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
