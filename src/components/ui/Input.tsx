import * as React from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  rightSlot?: React.ReactNode;
  containerClassName?: string;
}

export function Input({
  label,
  error,
  rightSlot,
  containerClassName = '',
  className = '',
  ...props
}: InputProps) {
  return (
    <View className={`gap-1.5 ${containerClassName}`}>
      {label && (
        <Text className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          {label}
        </Text>
      )}
      <View
        className={`flex-row items-center rounded-xl border px-3.5 bg-white dark:bg-zinc-900 ${
          error
            ? 'border-red-500'
            : 'border-zinc-300 dark:border-zinc-800'
        }`}
      >
        <TextInput
          placeholderTextColor="#71717a"
          className={`flex-1 py-3 text-sm text-zinc-900 dark:text-zinc-100 ${className}`}
          {...props}
        />
        {rightSlot}
      </View>
      {error && <Text className="text-xs text-red-500">{error}</Text>}
    </View>
  );
}
