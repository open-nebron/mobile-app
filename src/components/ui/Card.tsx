import * as React from 'react';
import { Text, View, type ViewProps } from 'react-native';

export function Card({
  children,
  className = '',
  ...props
}: ViewProps & { className?: string }) {
  return (
    <View
      className={`rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 ${className}`}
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
  const containerStyles = {
    neutral: 'bg-light-surface-container dark:bg-dark-surface-container',
    success: 'bg-light-primary-container/70 dark:bg-emerald-500/15',
    warning: 'bg-light-secondary-container/70 dark:bg-dark-secondary-container/70',
    destructive: 'bg-light-error-container/70 dark:bg-dark-error-container/70',
  };
  const textStyles = {
    neutral: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    success: 'text-light-on-primary-container dark:text-story-unviewed',
    warning: 'text-light-on-secondary-container dark:text-dark-on-secondary-container',
    destructive: 'text-light-on-error-container dark:text-dark-error',
  };

  return (
    <View className={`px-2.5 py-0.5 rounded-full self-start ${containerStyles[variant]}`}>
      <Text className={`text-[11px] font-semibold ${textStyles[variant]}`}>{label}</Text>
    </View>
  );
}
