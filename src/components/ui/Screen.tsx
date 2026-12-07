import * as React from 'react';
import { useColorScheme, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardShiftView } from './KeyboardShiftView';

export interface ScreenProps extends ViewProps {
  children: React.ReactNode;
  keyboardAvoiding?: boolean;
  edges?: Array<'top' | 'bottom' | 'left' | 'right'>;
  className?: string;
}

export function Screen({
  children,
  keyboardAvoiding = false,
  edges = ['top', 'left', 'right'],
  className = '',
  style,
  ...props
}: ScreenProps) {
  const isDark = useColorScheme() === 'dark';
  const bg = isDark ? '#09090b' : '#fafafa';

  const content = (
    <View
      style={[{ flex: 1, backgroundColor: bg }, style]}
      className={`flex-1 bg-zinc-50 dark:bg-zinc-950 ${className}`}
      {...props}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView
      edges={edges}
      style={{ flex: 1, backgroundColor: bg }}
      className="flex-1 bg-zinc-50 dark:bg-zinc-950"
    >
      {keyboardAvoiding ? (
        <KeyboardShiftView mode="screen">{content}</KeyboardShiftView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}
