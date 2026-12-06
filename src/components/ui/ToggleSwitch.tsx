import * as React from 'react';
import { Pressable, View } from 'react-native';

export function ToggleSwitch({
  value,
  onValueChange,
  disabled = false,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      className={`w-12 h-7 rounded-full p-1 justify-center ${
        value ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'
      } ${disabled ? 'opacity-45' : ''}`}
    >
      <View
        className={`w-5 h-5 rounded-full ${
          value
            ? 'self-end bg-white dark:bg-zinc-950'
            : 'self-start bg-white dark:bg-zinc-300'
        }`}
      />
    </Pressable>
  );
}
