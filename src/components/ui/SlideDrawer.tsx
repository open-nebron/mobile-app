import * as React from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

interface SlideDrawerProps {
  visible: boolean;
  onClose: () => void;
  side?: 'left' | 'right';
  widthFraction?: number;
  maxWidth?: number;
  children: React.ReactNode;
}

export function SlideDrawer({
  visible,
  onClose,
  side = 'left',
  widthFraction = 0.86,
  maxWidth = 356,
  children,
}: SlideDrawerProps) {
  const screenWidth = Dimensions.get('window').width;
  const panelWidth = Math.min(Math.round(screenWidth * widthFraction), maxWidth);
  const closedX = side === 'left' ? -panelWidth : panelWidth;

  const [mounted, setMounted] = React.useState(visible);
  const translateX = React.useRef(new Animated.Value(closedX)).current;
  const backdropOpacity = React.useRef(new Animated.Value(0)).current;

  const animateClose = React.useCallback(
    (cb?: () => void) => {
      Animated.parallel([
        Animated.timing(translateX, {
          toValue: closedX,
          duration: 210,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setMounted(false);
          cb?.();
        }
      });
    },
    [backdropOpacity, closedX, translateX]
  );

  React.useEffect(() => {
    if (visible) {
      setMounted(true);
      translateX.setValue(closedX);
      backdropOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          damping: 26,
          stiffness: 310,
          mass: 0.78,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (mounted) {
      animateClose();
    }
  }, [animateClose, backdropOpacity, closedX, mounted, translateX, visible]);

  const dismissGesture = React.useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX(side === 'left' ? [-14, -8] : [8, 14])
        .failOffsetY([-18, 18])
        .onUpdate((e) => {
          const clamped =
            side === 'left'
              ? Math.max(-panelWidth, Math.min(0, e.translationX))
              : Math.min(panelWidth, Math.max(0, e.translationX));
          translateX.setValue(clamped);
          const progress = 1 - Math.abs(clamped) / panelWidth;
          backdropOpacity.setValue(Math.max(0, Math.min(1, progress)));
        })
        .onEnd((e) => {
          const shouldClose =
            side === 'left'
              ? e.translationX < -panelWidth * 0.28 || e.velocityX < -500
              : e.translationX > panelWidth * 0.28 || e.velocityX > 500;
          if (shouldClose) {
            animateClose(onClose);
          } else {
            Animated.parallel([
              Animated.spring(translateX, {
                toValue: 0,
                useNativeDriver: true,
                damping: 26,
                stiffness: 310,
                mass: 0.78,
              }),
              Animated.timing(backdropOpacity, {
                toValue: 1,
                duration: 150,
                useNativeDriver: true,
              }),
            ]).start();
          }
        }),
    [animateClose, backdropOpacity, onClose, panelWidth, side, translateX]
  );

  if (!mounted) return null;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => animateClose(onClose)}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => animateClose(onClose)} />
        </Animated.View>

        <GestureDetector gesture={dismissGesture}>
          <Animated.View
            style={[
              styles.panel,
              {
                width: panelWidth,
                [side]: 0,
                transform: [{ translateX }],
              },
            ]}
          >
            {children}
          </Animated.View>
        </GestureDetector>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: '#09090b',
  },
});
