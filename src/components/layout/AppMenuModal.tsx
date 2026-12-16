import * as React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  BarChart3,
  Bookmark,
  ChevronRight,
  PenSquare,
  Phone,
  Radio,
  Search,
  Settings,
  UserPlus,
  X,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { isCreatorStudioEligible } from '@/lib/analytics-api';
import { useAppTheme } from '@/lib/theme';
import { useProfile } from '@/hooks/useProfile';

interface AppMenuModalProps {
  visible: boolean;
  onClose: () => void;
  onCreatePost?: () => void;
}

export function AppMenuModal({ visible, onClose, onCreatePost }: AppMenuModalProps) {
  const router = useRouter();
  const { data: profile } = useProfile();
  const { palette } = useAppTheme();
  const creatorEligible = isCreatorStudioEligible(profile);

  const navigate = (route: string) => {
    void Haptics.selectionAsync().catch(() => undefined);
    onClose();
    router.push(route as never);
  };

  const items: Array<{
    id: string;
    label: string;
    subtitle: string;
    badge?: string;
    icon: React.ReactNode;
    onPress: () => void;
  }> = [
    {
      id: 'search',
      label: 'Global Search',
      subtitle: 'Find people, posts, reels & spaces',
      icon: <Search size={18} color={palette.onSurfaceVariant} />,
      onPress: () => navigate('/search'),
    },
    {
      id: 'live',
      label: 'Live Streams',
      subtitle: 'Watch live broadcasts or go live',
      icon: <Radio size={18} color={palette.onSurfaceVariant} />,
      onPress: () => navigate('/live'),
    },
    {
      id: 'calls',
      label: 'Voice & Video Calls',
      subtitle: 'Recent calls history',
      icon: <Phone size={18} color={palette.onSurfaceVariant} />,
      onPress: () => navigate('/calls'),
    },
    {
      id: 'find-friends',
      label: 'Find Friends',
      subtitle: 'Match contacts CSV & suggestions',
      icon: <UserPlus size={18} color={palette.onSurfaceVariant} />,
      onPress: () => navigate('/find-friends'),
    },
    {
      id: 'saved',
      label: 'Saved',
      subtitle: 'Bookmarked posts & comments',
      icon: <Bookmark size={18} color={palette.onSurfaceVariant} />,
      onPress: () => navigate('/saved'),
    },
    ...(creatorEligible
      ? [
          {
            id: 'analytics',
            label: 'Analytics',
            subtitle: 'Views, reach & engagement',
            badge: 'Creator',
            icon: <BarChart3 size={18} color={palette.onSurfaceVariant} />,
            onPress: () => navigate('/analytics'),
          },
        ]
      : []),
    {
      id: 'settings',
      label: 'Settings',
      subtitle: 'Account, privacy & theme',
      icon: <Settings size={18} color={palette.onSurfaceVariant} />,
      onPress: () => navigate('/settings'),
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-black/70 justify-end">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="rounded-t-xl bg-light-surface-container-lowest dark:bg-dark-surface-container border-t border-light-outline-variant dark:border-dark-outline-variant pt-3 pb-7 max-h-[84%]"
        >
          <View className="w-10 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant self-center mb-3" />

          <View className="flex-row items-center justify-between px-5 pb-3.5 border-b border-light-outline-variant/60 dark:border-dark-outline-variant">
            {profile ? (
              <Pressable
                onPress={() => navigate('/profile')}
                className="flex-row items-center gap-3 flex-1 min-w-0 mr-2"
              >
                <View className="rounded-full border border-light-primary dark:border-dark-primary p-0.5">
                  <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="md" />
                </View>
                <View className="flex-1 min-w-0">
                  <Text
                    className="text-base font-bold text-light-on-surface dark:text-dark-on-surface"
                    numberOfLines={1}
                  >
                    {profile.name || profile.username}
                  </Text>
                  <Text
                    className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    numberOfLines={1}
                  >
                    @{profile.username} · View profile
                  </Text>
                </View>
              </Pressable>
            ) : (
              <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Menu
              </Text>
            )}
            <Pressable
              onPress={onClose}
              className="w-8 h-8 rounded-full items-center justify-center active:bg-light-surface-container dark:active:bg-dark-surface-container-high"
            >
              <X size={18} color={palette.onSurfaceVariant} />
            </Pressable>
          </View>

          <ScrollView className="px-4 pt-3" showsVerticalScrollIndicator={false}>
            <View className="gap-1">
              {onCreatePost ? (
                <Pressable
                  onPress={() => {
                    onClose();
                    onCreatePost();
                  }}
                  className="flex-row items-center gap-3 px-3.5 py-2.5 rounded-md bg-light-primary dark:bg-dark-primary mb-1.5 active:opacity-85"
                >
                  <PenSquare size={18} color={palette.onPrimary} />
                  <Text className="text-sm font-semibold text-white dark:text-dark-on-primary">
                    Create Post
                  </Text>
                </Pressable>
              ) : null}

              {items.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={item.onPress}
                  className="flex-row items-center justify-between px-2.5 py-2.5 rounded-md active:bg-light-surface-container dark:active:bg-dark-surface-container-high"
                >
                  <View className="flex-row items-center gap-3 flex-1 min-w-0">
                    <View className="w-7 h-7 items-center justify-center">{item.icon}</View>
                    <View className="flex-1 min-w-0">
                      <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {item.label}
                      </Text>
                      <Text
                        className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                        numberOfLines={1}
                      >
                        {item.subtitle}
                      </Text>
                    </View>
                  </View>
                  <View className="flex-row items-center gap-2">
                    {item.badge ? (
                      <View className="px-2 py-0.5 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant">
                        <Text className="text-[11px] font-semibold text-light-on-surface-variant dark:text-dark-primary">
                          {item.badge}
                        </Text>
                      </View>
                    ) : null}
                    <ChevronRight size={16} color={palette.outline} />
                  </View>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
