import * as React from 'react';
import { Text, View, type ViewProps } from 'react-native';

export function Card({
  children,
  className = '',
  ...props
}: ViewProps & { className?: string }) {
  return (
    <View
      className={`rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 ${className}`}
      {...props}
    >
      {children}
    </View>
  );
}

export function Badge({
  label,
  variant = 'neutral',
}: {
  label: string;
  variant?: 'neutral' | 'success' | 'warning' | 'destructive';
}) {
  const styles = {
    neutral: 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300',
    success: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    destructive: 'bg-red-500/15 text-red-600 dark:text-red-400',
  };

  return (
    <View className={`px-2 py-0.5 rounded-full self-start ${styles[variant].split(' ').slice(0, 2).join(' ')}`}>
      <Text className={`text-[11px] font-medium ${styles[variant]}`}>{label}</Text>
    </View>
  );
}
