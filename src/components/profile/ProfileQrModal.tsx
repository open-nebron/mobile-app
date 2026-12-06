import * as React from 'react';
import { Modal, Pressable, Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Lock, Share2, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { getProfileShareUrl } from '@/lib/analytics-api';
import { useServerStore } from '@/stores/server-store';
import type { UserProfile } from '@/types';

export interface ProfileQrModalProps {
  visible: boolean;
  onClose: () => void;
  profile: Pick<
    UserProfile,
    'userId' | 'username' | 'name' | 'avatarUrl' | 'isPrivate' | 'verified'
  >;
}

export function ProfileQrModal({ visible, onClose, profile }: ProfileQrModalProps) {
  const serverConfig = useServerStore((s) => s.config);
  const shareUrl = React.useMemo(
    () => getProfileShareUrl(profile, serverConfig),
    [profile, serverConfig]
  );

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Connect with @${profile.username} on Nebron: ${shareUrl}`,
        url: shareUrl,
      });
    } catch {
      // Cancelled share sheet
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/60 px-6">
        <View className="w-full max-w-sm rounded-3xl bg-white dark:bg-zinc-950 p-6 border border-zinc-200 dark:border-zinc-800 items-center">
          <View className="w-full flex-row items-center justify-between mb-4">
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Share Profile
            </Text>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="lg" />
          <Text className="mt-2.5 text-base font-bold text-zinc-900 dark:text-zinc-100">
            {profile.name || profile.username}
          </Text>
          <View className="flex-row items-center gap-1 mt-0.5">
            <Text className="text-xs text-zinc-500">@{profile.username}</Text>
            {profile.isPrivate ? <Lock size={11} color="#71717a" /> : null}
          </View>

          <View className="mt-5 rounded-2xl bg-white p-4 border border-zinc-200">
            <QRCode value={shareUrl} size={184} backgroundColor="#ffffff" color="#09090b" />
          </View>

          <Text className="mt-3 text-[11px] text-zinc-500 text-center" numberOfLines={2}>
            {shareUrl}
          </Text>

          <Button
            variant="primary"
            className="mt-4 w-full"
            onPress={() => {
              void handleShare();
            }}
          >
            <View className="flex-row items-center gap-2">
              <Share2 size={15} color="#71717a" />
              <Text className="text-sm font-semibold text-white dark:text-zinc-950">
                Share Profile Link
              </Text>
            </View>
          </Button>
        </View>
      </View>
    </Modal>
  );
}
