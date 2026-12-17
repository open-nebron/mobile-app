import * as React from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  Platform,
  View,
  type KeyboardEvent,
  type LayoutChangeEvent,
  type ViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeKeyboardLift } from '@/lib/keyboard-lift';

export { computeKeyboardLift };

export const ScreenBottomInsetContext = React.createContext<boolean>(false);

export interface KeyboardShiftViewProps extends ViewProps {
  children: React.ReactNode;
  /**
   * Use `'modal'` inside React Native `<Modal>` dialogs (which do not inherit MainActivity adjustResize).
   * Use `'screen'` for normal routes; automatically avoids double-lifting if OS already resized.
   */
  mode?: 'screen' | 'modal';
  hasBottomSafeArea?: boolean;
  extraOffset?: number;
  onKeyboardShow?: (keyboardHeight: number) => void;
  className?: string;
}

export function KeyboardShiftView({
  children,
  mode = 'screen',
  hasBottomSafeArea,
  extraOffset = 0,
  onKeyboardShow,
  className = '',
  style,
  ...rest
}: KeyboardShiftViewProps) {
  const insets = useSafeAreaInsets();
  const screenHasBottomSafeArea = React.useContext(ScreenBottomInsetContext);
  const resolvedBottomSafeArea = hasBottomSafeArea ?? screenHasBottomSafeArea;
  const baseHeightRef = React.useRef<number | null>(null);
  const currentHeightRef = React.useRef<number>(0);
  const keyboardHeightRef = React.useRef<number>(0);
  const showTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const animPadding = React.useRef(new Animated.Value(0)).current;

  const animateTo = React.useCallback(
    (target: number, duration = 180) => {
      Animated.timing(animPadding, {
        toValue: target,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    },
    [animPadding]
  );

  const updateLift = React.useCallback(
    (kbHeight: number, duration?: number) => {
      const lift = computeKeyboardLift({
        keyboardHeight: kbHeight,
        baseHeight: baseHeightRef.current,
        currentHeight: currentHeightRef.current,
        bottomInset: insets.bottom,
        hasBottomSafeArea: resolvedBottomSafeArea,
        platform: Platform.OS,
        forceModalLift: mode === 'modal',
      });
      animateTo(lift > 0 ? lift + extraOffset : 0, duration);
    },
    [animateTo, extraOffset, insets.bottom, mode, resolvedBottomSafeArea]
  );

  React.useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e: KeyboardEvent) => {
      const h = e.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = h;
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
      }
      // Delay a frame on screen mode so adjustResize onLayout fires first if active
      showTimerRef.current = setTimeout(() => {
        showTimerRef.current = null;
        updateLift(h, e.duration || 180);
        onKeyboardShow?.(h);
      }, 24);
    };

    const onHide = (e: KeyboardEvent) => {
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      keyboardHeightRef.current = 0;
      animateTo(0, e?.duration || 160);
    };

    const s1 = Keyboard.addListener(showEvent, onShow);
    const s2 = Keyboard.addListener(hideEvent, onHide);
    return () => {
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      s1.remove();
      s2.remove();
    };
  }, [animateTo, onKeyboardShow, updateLift]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    currentHeightRef.current = h;
    if (keyboardHeightRef.current === 0 && h > 0) {
      baseHeightRef.current = h;
    } else if (keyboardHeightRef.current > 0) {
      updateLift(keyboardHeightRef.current, 120);
    }
  };

  const justifyContent = className.includes('justify-end')
    ? ('flex-end' as const)
    : className.includes('justify-center')
      ? ('center' as const)
      : undefined;

  return (
    <View onLayout={handleLayout} className={`flex-1 ${className}`} {...rest}>
      <Animated.View
        style={[
          { flex: 1, paddingBottom: animPadding },
          justifyContent ? { justifyContent } : null,
          style,
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}
