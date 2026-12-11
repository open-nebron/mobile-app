import * as React from 'react';
import { Circle, EyeOff, MinusCircle, Moon } from 'lucide-react-native';

export type PresenceStateValue = 'active' | 'away' | 'focus' | 'hidden' | 'offline';
export type AnyMobilePresence = PresenceStateValue | 'online' | 'offline';

export function resolveMobilePresence(
  state?: AnyMobilePresence | null
): PresenceStateValue {
  if (state === 'online' || state === 'active') return 'active';
  if (state === 'away' || state === 'focus' || state === 'hidden') return state;
  return 'offline';
}

export function getMobilePresenceLabel(state?: AnyMobilePresence | null): string {
  const effective = resolveMobilePresence(state);
  switch (effective) {
    case 'active':
      return 'Active';
    case 'away':
      return 'Away';
    case 'focus':
      return 'Focus Mode';
    case 'hidden':
      return 'Hidden';
    case 'offline':
    default:
      return 'Offline';
  }
}

export function PresenceStatusIcon({
  state,
  size = 13,
}: {
  state?: AnyMobilePresence | null;
  size?: number;
}) {
  const effective = resolveMobilePresence(state);
  switch (effective) {
    case 'active':
      return <Circle size={size} color="#10b981" fill="#10b981" />;
    case 'away':
      return <Moon size={size} color="#eab308" fill="#eab308" />;
    case 'focus':
      return <MinusCircle size={size} color="#ef4444" fill="#ef4444" />;
    case 'hidden':
    case 'offline':
    default:
      return <EyeOff size={size} color="#71717a" />;
  }
}
