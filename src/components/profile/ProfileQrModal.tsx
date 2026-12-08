import * as React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Lock, Share2, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { useToast } from '@/components/ui/Toast';
import { buildShareLink, type ShareTarget } from '@/lib/share-utils';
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
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [copied, setCopied] = React.useState(false);

  const shareUrl = React.useMemo(
    () =>
      buildShareLink(
        {
          kind: 'profile',
          userId: profile.userId,
          username: profile.username,
          name: profile.name,
          avatarUrl: profile.avatarUrl,
          isPrivate: profile.isPrivate,
        },
        serverConfig
      ),
    [profile, serverConfig]
  );

  const handleOpenShareSheet = () => {
    setShareTarget({
      kind: 'profile',
      userId: profile.userId,
      username: profile.username,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      isPrivate: profile.isPrivate,
    });
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    showToast('Link copied', shareUrl, 'success');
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

          <View className="mt-4 w-full flex-row gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onPress={() => {
                void handleCopy();
              }}
            >
              <View className="flex-row items-center gap-1.5">
                {copied ? <Check size={15} color="#10b981" /> : <Copy size={15} color="#71717a" />}
                <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {copied ? 'Copied' : 'Copy Link'}
                </Text>
              </View>
            </Button>

            <Button
              variant="primary"
              className="flex-1"
              onPress={handleOpenShareSheet}
            >
              <View className="flex-row items-center gap-1.5">
                <Share2 size={15} color="#3b82f6" />
                <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                  Share Profile
                </Text>
              </View>
            </Button>
          </View>
        </View>
      </View>

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Modal>
  );
}
