import * as React from 'react';
import { useColorScheme, View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallStore } from '@/stores/call-store';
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
  const hasTopCallBanner = useCallStore(
    (s) => s.minimized && (s.callState.kind === 'active' || Boolean(s.activeVoice))
  );
  const resolvedEdges = React.useMemo(
    () => (hasTopCallBanner ? edges.filter((e) => e !== 'top') : edges),
    [edges, hasTopCallBanner]
  );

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
      edges={resolvedEdges}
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
