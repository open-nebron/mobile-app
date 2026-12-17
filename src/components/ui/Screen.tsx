import * as React from 'react';
import { View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '@/lib/theme';
import { useCallStore } from '@/stores/call-store';
import { KeyboardShiftView, ScreenBottomInsetContext } from './KeyboardShiftView';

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
  const { palette } = useAppTheme();
  const bg = palette.surface;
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
      className={`flex-1 bg-light-surface dark:bg-dark-surface ${className}`}
      {...props}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView
      edges={resolvedEdges}
      style={{ flex: 1, backgroundColor: bg }}
      className="flex-1 bg-light-surface dark:bg-dark-surface"
    >
      <ScreenBottomInsetContext.Provider value={resolvedEdges.includes('bottom')}>
        {keyboardAvoiding ? (
          <KeyboardShiftView mode="screen">{content}</KeyboardShiftView>
        ) : (
          content
        )}
      </ScreenBottomInsetContext.Provider>
    </SafeAreaView>
  );
}
