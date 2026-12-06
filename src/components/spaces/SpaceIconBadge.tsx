import * as React from 'react';
import { Image, Text, View } from 'react-native';
import {
  getSpaceInitials,
  resolveSpaceIconUri,
  type SpaceIconLike,
} from '@/lib/spaces-api';
import { useServerStore } from '@/stores/server-store';

const SIZE_MAP = {
  xs: { box: 'w-7 h-7 rounded-lg', text: 'text-[10px]' },
  sm: { box: 'w-9 h-9 rounded-xl', text: 'text-xs' },
  md: { box: 'w-11 h-11 rounded-2xl', text: 'text-sm' },
  lg: { box: 'w-14 h-14 rounded-2xl', text: 'text-base' },
} as const;

export function SpaceIconBadge({
  space,
  size = 'md',
  active = false,
}: {
  space?: SpaceIconLike | null;
  size?: keyof typeof SIZE_MAP;
  active?: boolean;
}) {
  const config = useServerStore((s) => s.config);
  const [failed, setFailed] = React.useState(false);
  const uri = React.useMemo(() => resolveSpaceIconUri(space, config), [space, config]);

  React.useEffect(() => {
    setFailed(false);
  }, [uri]);

  const { box, text } = SIZE_MAP[size];
  const initials = getSpaceInitials(space?.name);

  return (
    <View
      className={`${box} shrink-0 overflow-hidden items-center justify-center border ${
        active
          ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
          : 'border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800'
      }`}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          className="w-full h-full"
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Text
          className={`${text} font-bold ${
            active ? 'text-white dark:text-zinc-950' : 'text-zinc-800 dark:text-zinc-100'
          }`}
        >
          {initials}
        </Text>
      )}
    </View>
  );
}
