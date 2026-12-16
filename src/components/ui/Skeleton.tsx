import * as React from 'react';
import { Animated, View, type ViewStyle } from 'react-native';

interface SkeletonProps {
  className?: string;
  style?: ViewStyle;
}

export function Skeleton({ className = '', style }: SkeletonProps) {
  const opacity = React.useRef(new Animated.Value(0.45)).current;

  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 750,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[{ opacity }, style]}
      className={`rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high ${className}`}
    />
  );
}

export function StoryBarSkeleton() {
  return (
    <View className="flex-row items-center gap-2 px-4 py-2">
      {[0, 1, 2, 3].map((idx) => (
        <Skeleton key={idx} className="w-24 h-36 rounded-md" />
      ))}
    </View>
  );
}

export function FeedPostSkeleton() {
  return (
    <View className="mx-4 mb-4 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant/40 dark:border-dark-outline-variant/40 p-4 gap-3">
      <View className="flex-row items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-full" />
        <View className="flex-1 gap-1.5">
          <Skeleton className="w-32 h-3.5 rounded-sm" />
          <Skeleton className="w-20 h-2.5 rounded-sm" />
        </View>
      </View>
      <View className="gap-2">
        <Skeleton className="w-full h-3 rounded-sm" />
        <Skeleton className="w-4/5 h-3 rounded-sm" />
      </View>
      <Skeleton className="w-full h-44 rounded-md" />
      <View className="flex-row items-center justify-between rounded-full bg-light-surface-container/60 dark:bg-dark-surface-container/60 px-4 py-2">
        <Skeleton className="w-12 h-3 rounded-full" />
        <Skeleton className="w-12 h-3 rounded-full" />
        <Skeleton className="w-12 h-3 rounded-full" />
        <Skeleton className="w-8 h-3 rounded-full" />
      </View>
    </View>
  );
}

export function FeedSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <View className="py-1">
      {Array.from({ length: count }).map((_, i) => (
        <FeedPostSkeleton key={i} />
      ))}
    </View>
  );
}

export function UserRowSkeleton() {
  return (
    <View className="flex-row items-center justify-between gap-3 rounded-2xl bg-zinc-100/70 dark:bg-zinc-900/70 p-3.5">
      <View className="flex-row items-center gap-3 flex-1">
        <Skeleton className="w-11 h-11 rounded-full" />
        <View className="flex-1 gap-1.5">
          <Skeleton className="w-36 h-3.5 rounded-md" />
          <Skeleton className="w-24 h-2.5 rounded-md" />
        </View>
      </View>
      <Skeleton className="w-18 h-7 rounded-full" />
    </View>
  );
}

export function CardListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <View className="px-4 py-3 gap-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <UserRowSkeleton key={i} />
      ))}
    </View>
  );
}

export function ProfileSkeleton() {
  return (
    <View className="p-4 gap-4">
      <Skeleton className="w-full h-32 rounded-3xl" />
      <View className="flex-row items-center gap-3.5 px-1">
        <Skeleton className="w-16 h-16 rounded-full" />
        <View className="flex-1 gap-2">
          <Skeleton className="w-40 h-4 rounded-md" />
          <Skeleton className="w-24 h-3 rounded-md" />
        </View>
      </View>
      <Skeleton className="w-full h-3 rounded-md" />
      <Skeleton className="w-3/4 h-3 rounded-md" />
      <FeedPostSkeleton />
    </View>
  );
}
