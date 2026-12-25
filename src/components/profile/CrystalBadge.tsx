import * as React from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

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
            d="M12 2.5L4.5 9.5L12 21.5L19.5 9.5L12 2.5Z"
            stroke="#71717a"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <Path d="M4.5 9.5H19.5" stroke="#52525b" strokeWidth={1.2} />
        </Svg>
      </View>
    );
  }

  if (plan === 'crystel_lite') {
    return (
      <View accessibilityLabel="Crystel Lite">
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Defs>
            <LinearGradient id="cliteOuter" x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor="#bae6fd" />
              <Stop offset="50%" stopColor="#38bdf8" />
              <Stop offset="100%" stopColor="#0284c7" />
            </LinearGradient>
          </Defs>
          <Path d="M12 2L4.5 9.2L12 22L19.5 9.2L12 2Z" fill="url(#cliteOuter)" />
          <Path d="M12 2L8.2 9.2H15.8L12 2Z" fill="#f0f9ff" fillOpacity={0.7} />
          <Path d="M8.2 9.2L12 22L15.8 9.2H8.2Z" fill="#e0f2fe" fillOpacity={0.28} />
          <Path
            d="M12 2L4.5 9.2L12 22L19.5 9.2L12 2Z"
            stroke="#e0f2fe"
            strokeOpacity={0.65}
            strokeWidth={0.8}
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    );
  }

  return (
    <View accessibilityLabel="Crystel">
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Defs>
          <LinearGradient id="crystelBody" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#67e8f9" />
            <Stop offset="42%" stopColor="#a855f7" />
            <Stop offset="100%" stopColor="#ec4899" />
          </LinearGradient>
        </Defs>
        <Path d="M7 3.5H17L21.5 9.2L12 21.5L2.5 9.2L7 3.5Z" fill="url(#crystelBody)" />
        <Path d="M7 3.5L9.2 9.2H14.8L17 3.5H7Z" fill="#ffffff" fillOpacity={0.48} />
        <Path d="M9.2 9.2H14.8L12 21.5L9.2 9.2Z" fill="#f5d0fe" fillOpacity={0.32} />
        <Path
          d="M7 3.5H17L21.5 9.2L12 21.5L2.5 9.2L7 3.5Z"
          stroke="#fae8ff"
          strokeOpacity={0.7}
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <Path
          d="M19.8 2.2L20.3 3.7L21.8 4.2L20.3 4.7L19.8 6.2L19.3 4.7L17.8 4.2L19.3 3.7L19.8 2.2Z"
          fill="#ffffff"
        />
      </Svg>
    </View>
  );
}
