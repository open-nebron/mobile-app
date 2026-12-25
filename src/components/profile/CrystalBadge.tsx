import * as React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export type CrystalTier = 'free' | 'crystel_lite' | 'crystel';

export function CrystalBadge({
  plan,
  size = 18,
  showEmpty = false,
}: {
  plan?: CrystalTier | null;
  size?: number;
  showEmpty?: boolean;
}) {
  if (!plan || plan === 'free') {
    if (!showEmpty) return null;
    return (
      <View accessibilityLabel="Free">
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 2.2L6.5 9.2L12 21.8L17.5 9.2L12 2.2Z"
            stroke="#71717a"
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <Path d="M6.5 9.2H17.5" stroke="#52525b" strokeWidth={1.2} />
          <Path d="M12 2.2V21.8" stroke="#52525b" strokeWidth={1} strokeOpacity={0.6} />
        </Svg>
      </View>
    );
  }

  if (plan === 'crystel_lite') {
    return (
      <View accessibilityLabel="Crystel Lite">
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Defs>
            <LinearGradient id="clLeft" x1="6" y1="2" x2="12" y2="22" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor="#e0f2fe" />
              <Stop offset="45%" stopColor="#38bdf8" />
              <Stop offset="100%" stopColor="#0369a1" />
            </LinearGradient>
            <LinearGradient id="clRight" x1="12" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor="#7dd3fc" />
              <Stop offset="55%" stopColor="#0ea5e9" />
              <Stop offset="100%" stopColor="#0c4a6e" />
            </LinearGradient>
          </Defs>
          <Path d="M12 1.5L5.2 9.8L12 22.5V1.5Z" fill="url(#clLeft)" />
          <Path d="M12 1.5L18.8 9.8L12 22.5V1.5Z" fill="url(#clRight)" />
          <Path d="M12 1.5L8.6 10L12 14.2V1.5Z" fill="#ffffff" fillOpacity={0.7} />
          <Path d="M5.2 9.8L8.6 10L12 22.5L5.2 9.8Z" fill="#0284c7" fillOpacity={0.35} />
          <Path d="M18.8 9.8L15.4 10L12 22.5L18.8 9.8Z" fill="#082f49" fillOpacity={0.38} />
          <Path d="M8.6 10H15.4L12 14.2L8.6 10Z" fill="#e0f2fe" fillOpacity={0.45} />
          <Path
            d="M12 1.5L5.2 9.8L12 22.5L18.8 9.8L12 1.5Z"
            stroke="#e0f2fe"
            strokeOpacity={0.75}
            strokeWidth={0.75}
            strokeLinejoin="round"
          />
          <Circle cx={9.2} cy={6.2} r={0.9} fill="#ffffff" fillOpacity={0.95} />
        </Svg>
      </View>
    );
  }

  return (
    <View accessibilityLabel="Crystel">
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Defs>
          <LinearGradient id="crMain" x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#67e8f9" />
            <Stop offset="40%" stopColor="#a855f7" />
            <Stop offset="100%" stopColor="#ec4899" />
          </LinearGradient>
          <LinearGradient id="crWingL" x1="1" y1="8" x2="9" y2="20" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#22d3ee" />
            <Stop offset="100%" stopColor="#6366f1" />
          </LinearGradient>
          <LinearGradient id="crWingR" x1="15" y1="8" x2="23" y2="20" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#c084fc" />
            <Stop offset="100%" stopColor="#db2777" />
          </LinearGradient>
        </Defs>
        <Path
          d="M5.4 7.5L1.8 11.8L8.4 20.5L7.4 10.6L5.4 7.5Z"
          fill="url(#crWingL)"
          stroke="#cffafe"
          strokeOpacity={0.55}
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
        <Path
          d="M18.6 7.5L22.2 11.8L15.6 20.5L16.6 10.6L18.6 7.5Z"
          fill="url(#crWingR)"
          stroke="#fce7f3"
          strokeOpacity={0.55}
          strokeWidth={0.6}
          strokeLinejoin="round"
        />
        <Path d="M12 1.8L6.2 9.4L12 22.4L17.8 9.4L12 1.8Z" fill="url(#crMain)" />
        <Path d="M12 1.8L9.2 9.4H14.8L12 1.8Z" fill="#ffffff" fillOpacity={0.75} />
        <Path d="M9.2 9.4L12 22.4L14.8 9.4H9.2Z" fill="#f5d0fe" fillOpacity={0.34} />
        <Path d="M6.2 9.4L9.2 9.4L12 22.4L6.2 9.4Z" fill="#ffffff" fillOpacity={0.22} />
        <Path d="M17.8 9.4L14.8 9.4L12 22.4L17.8 9.4Z" fill="#701a75" fillOpacity={0.32} />
        <Path
          d="M12 1.8L6.2 9.4L12 22.4L17.8 9.4L12 1.8Z"
          stroke="#fae8ff"
          strokeOpacity={0.82}
          strokeWidth={0.75}
          strokeLinejoin="round"
        />
        <Path
          d="M19.8 1.8L20.3 3.4L21.9 3.9L20.3 4.4L19.8 6L19.3 4.4L17.7 3.9L19.3 3.4L19.8 1.8Z"
          fill="#ffffff"
        />
        <Circle cx={4.3} cy={5.2} r={0.85} fill="#e0f2fe" />
      </Svg>
    </View>
  );
}
