import * as React from 'react';
import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  title?: string;
  children?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  className?: string;
}

const VARIANT_BOX: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-zinc-900 dark:bg-zinc-100',
  secondary: 'bg-zinc-200 dark:bg-zinc-800',
  outline: 'border border-zinc-300 dark:border-zinc-700 bg-transparent',
  ghost: 'bg-transparent',
  destructive: 'bg-red-600 dark:bg-red-600',
};

const VARIANT_TEXT: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'text-white dark:text-zinc-950 font-semibold',
  secondary: 'text-zinc-900 dark:text-zinc-100 font-medium',
  outline: 'text-zinc-900 dark:text-zinc-100 font-medium',
  ghost: 'text-zinc-700 dark:text-zinc-300 font-medium',
  destructive: 'text-white font-semibold',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-9 px-3 rounded-lg',
  md: 'h-11 px-4 rounded-xl',
  lg: 'h-12 px-5 rounded-xl',
};

export function Button({
  title,
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <Pressable
      disabled={isDisabled}
      className={`flex-row items-center justify-center gap-2 ${SIZE_CLASSES[size]} ${VARIANT_BOX[variant]} ${
        isDisabled ? 'opacity-50' : 'active:opacity-80'
      } ${className}`}
      {...props}
    >
      {loading && (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? '#71717a' : '#a1a1aa'}
        />
      )}
      {title ? (
        <Text className={`text-sm ${VARIANT_TEXT[variant]}`}>{title}</Text>
      ) : (
        children
      )}
    </Pressable>
  );
}
