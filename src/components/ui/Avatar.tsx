import * as React from 'react';
import { Image, Text, View } from 'react-native';

export interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
};

const TEXT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'text-[10px]',
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-lg',
  xl: 'text-2xl',
};

export function Avatar({
  uri,
  name,
  size = 'md',
  online,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [uri]);

  const initial = (name?.trim()?.[0] || 'U').toUpperCase();

  return (
    <View className={`relative shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
      <View
        className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 items-center justify-center`}
      >
        {uri && !imgFailed ? (
          <Image
            source={{ uri }}
            className="w-full h-full"
            resizeMode="cover"
            accessibilityLabel={name || 'User avatar'}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <Text
            className={`${TEXT_CLASSES[size]} font-semibold text-zinc-700 dark:text-zinc-200`}
          >
            {initial}
          </Text>
        )}
      </View>
      {typeof online === 'boolean' && (
        <View
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-zinc-950 ${
            online ? 'bg-emerald-500' : 'bg-zinc-400 dark:bg-zinc-600'
          }`}
        />
      )}
    </View>
  );
}
