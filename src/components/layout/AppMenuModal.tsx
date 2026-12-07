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
import { useProfile } from '@/hooks/useProfile';

interface AppMenuModalProps {
  visible: boolean;
  onClose: () => void;
  onCreatePost?: () => void;
}

const ICON_COLOR = '#a1a1aa';

export function AppMenuModal({ visible, onClose, onCreatePost }: AppMenuModalProps) {
  const router = useRouter();
  const { data: profile } = useProfile();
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
    icon: React.ReactNode;
    onPress: () => void;
  }> = [
    ...(onCreatePost
      ? [
          {
            id: 'create',
            label: 'Create Post',
            subtitle: 'Share text, photo, or reel to feed',
            icon: <PenSquare size={18} color={ICON_COLOR} />,
            onPress: () => {
              onClose();
              onCreatePost();
            },
          },
        ]
      : []),
    {
      id: 'search',
      label: 'Global Search',
      subtitle: 'Find people, posts, reels & spaces',
      icon: <Search size={18} color={ICON_COLOR} />,
      onPress: () => navigate('/search'),
    },
    {
      id: 'live',
      label: 'Live Streams',
      subtitle: 'Watch live broadcasts or go live',
      icon: <Radio size={18} color={ICON_COLOR} />,
      onPress: () => navigate('/live'),
    },
    {
      id: 'calls',
      label: 'Voice & Video Calls',
      subtitle: 'Recent calls history',
      icon: <Phone size={18} color={ICON_COLOR} />,
      onPress: () => navigate('/calls'),
    },
    {
      id: 'find-friends',
      label: 'Find Friends',
      subtitle: 'Match contacts CSV & suggestions',
      icon: <UserPlus size={18} color={ICON_COLOR} />,
      onPress: () => navigate('/find-friends'),
    },
    {
      id: 'saved',
      label: 'Saved',
      subtitle: 'Bookmarked posts & comments',
      icon: <Bookmark size={18} color={ICON_COLOR} />,
      onPress: () => navigate('/saved'),
    },
    ...(creatorEligible
      ? [
          {
            id: 'analytics',
            label: 'Analytics',
            subtitle: 'Views, reach & engagement',
            icon: <BarChart3 size={18} color={ICON_COLOR} />,
            onPress: () => navigate('/analytics'),
          },
        ]
      : []),
    {
      id: 'settings',
      label: 'Settings',
      subtitle: 'Account, privacy & theme',
      icon: <Settings size={18} color={ICON_COLOR} />,
      onPress: () => navigate('/settings'),
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-black/60 justify-end">
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="rounded-t-3xl bg-white dark:bg-zinc-950 pt-3 pb-7 max-h-[82%]"
        >
          <View className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 self-center mb-3" />

          <View className="flex-row items-center justify-between px-5 pb-3">
            {profile ? (
              <Pressable
                onPress={() => navigate('/profile')}
                className="flex-row items-center gap-3 flex-1 min-w-0 mr-2"
              >
                <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="md" />
                <View className="flex-1 min-w-0">
                  <Text
                    className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
                    numberOfLines={1}
                  >
                    {profile.name || profile.username}
                  </Text>
                  <Text className="text-xs text-zinc-500" numberOfLines={1}>
                    @{profile.username} · View profile
                  </Text>
                </View>
              </Pressable>
            ) : (
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">Menu</Text>
            )}
            <Pressable onPress={onClose} className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900">
              <X size={18} color="#71717a" />
            </Pressable>
          </View>

          <ScrollView className="px-4" showsVerticalScrollIndicator={false}>
            <View className="overflow-hidden rounded-2xl bg-zinc-100/80 dark:bg-zinc-900">
              {items.map((item, idx) => (
                <View key={item.id}>
                  {idx > 0 ? (
                    <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-[60px]" />
                  ) : null}
                  <Pressable
                    onPress={item.onPress}
                    className="flex-row items-center justify-between px-3.5 py-3 active:opacity-70"
                  >
                    <View className="flex-row items-center gap-3 flex-1 min-w-0">
                      <View className="w-9 h-9 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 items-center justify-center">
                        {item.icon}
                      </View>
                      <View className="flex-1 min-w-0">
                        <Text className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.label}
                        </Text>
                        <Text className="text-[11px] text-zinc-500 mt-0.5" numberOfLines={1}>
                          {item.subtitle}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={16} color="#52525b" />
                  </Pressable>
                </View>
              ))}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
