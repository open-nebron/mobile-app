import * as React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, ImagePlus, Trash2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { useAppTheme } from '@/lib/theme';
import { useProfile } from '@/hooks/useProfile';

export default function EditProfileScreen() {
  const { palette, shared } = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile, isLoading } = useProfile();

  const [name, setName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [bio, setBio] = React.useState('');
  const [about, setAbout] = React.useState('');
  const [link, setLink] = React.useState('');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [uploadingBanner, setUploadingBanner] = React.useState(false);

  React.useEffect(() => {
    if (!profile) return;
    setName(profile.name || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setAbout(profile.about || '');
    setLink(profile.link || '');
  }, [profile]);

  const handlePickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return;
    setUploadingAvatar(true);
    try {
      const asset = res.assets[0];
      await profileApi.uploadAvatarAsset({
        uri: asset.uri,
        mimeType: asset.mimeType,
        name: asset.fileName,
        fileSize: asset.fileSize,
      });
      await queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      showToast('Avatar Updated', 'Your profile photo has been saved.', 'success');
    } catch (err) {
      showToast('Upload failed', (err as Error).message || 'Could not update avatar.', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePickBanner = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return;
    setUploadingBanner(true);
    try {
      const asset = res.assets[0];
      await profileApi.uploadBannerAsset({
        uri: asset.uri,
        mimeType: asset.mimeType,
        name: asset.fileName,
        fileSize: asset.fileSize,
      });
      await queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      showToast('Banner Updated', 'Your profile banner has been saved.', 'success');
    } catch (err) {
      showToast('Upload failed', (err as Error).message || 'Could not update banner.', 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleRemoveBanner = async () => {
    setUploadingBanner(true);
    try {
      await profileApi.deleteBanner();
      await queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      showToast('Banner Removed', undefined, 'success');
    } catch (err) {
      showToast('Failed', (err as Error).message || 'Could not remove banner.', 'error');
    } finally {
      setUploadingBanner(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!profile) return;
      const trimmedUser = username.trim().toLowerCase();
      if (trimmedUser && trimmedUser !== profile.username.toLowerCase()) {
        const availability = await profileApi.checkUsername(trimmedUser);
        if (!availability.available) {
          throw new Error(`Username unavailable (${availability.reason || 'taken'})`);
        }
        await profileApi.updateUsername(trimmedUser);
      }
      await profileApi.updateProfile({
        name: name.trim() || null,
        bio: bio.trim() || null,
        about: about.trim() || null,
        link: link.trim() || null,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      router.back();
    },
    onError: (err: Error) => {
      showToast('Save failed', err.message || 'Could not update profile.', 'error');
    },
  });

  if (isLoading || !profile) {
    return (
      <Screen className="items-center justify-center">
        <ActivityIndicator />
      </Screen>
    );
  }

  return (
    <Screen keyboardAvoiding edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center justify-between px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <View className="flex-row items-center gap-2.5">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
            accessibilityLabel="Back to Settings"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
            Profile & Handle
          </Text>
        </View>
        <Pressable
          disabled={saveMutation.isPending}
          onPress={() => saveMutation.mutate()}
          className={`px-4 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary ${
            saveMutation.isPending ? 'opacity-60' : 'active:opacity-85'
          }`}
        >
          <Text className="text-xs font-semibold text-light-on-primary dark:text-dark-on-primary">
            {saveMutation.isPending ? 'Saving...' : 'Save'}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Banner Uploader */}
        <View className="h-32 bg-light-surface-container dark:bg-dark-surface-container relative">
          {profile.bannerUrl ? (
            <Image source={{ uri: profile.bannerUrl }} className="w-full h-full" resizeMode="cover" />
          ) : null}
          <View className="absolute inset-0 bg-black/35 flex-row items-center justify-center gap-2">
            <Pressable
              disabled={uploadingBanner}
              onPress={() => {
                void handlePickBanner();
              }}
              className="px-3.5 py-1.5 rounded-full bg-light-surface-container/90 dark:bg-dark-surface-container/90 flex-row items-center gap-1.5"
            >
              {uploadingBanner ? (
                <ActivityIndicator size="small" color={palette.onSurface} />
              ) : (
                <Camera size={13} color={palette.onSurface} />
              )}
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                {profile.bannerUrl ? 'Change Banner' : 'Add Banner'}
              </Text>
            </Pressable>
            {profile.bannerUrl ? (
              <Pressable
                disabled={uploadingBanner}
                onPress={() => {
                  void handleRemoveBanner();
                }}
                className="px-3 py-1.5 rounded-full bg-light-error-container/90 dark:bg-dark-error-container/90 flex-row items-center gap-1"
              >
                <Trash2 size={12} color={palette.onErrorContainer} />
                <Text className="text-xs font-semibold text-light-on-error-container dark:text-dark-on-error-container">
                  Remove
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Avatar Uploader */}
        <View className="px-4 -mt-10 mb-5 flex-row items-end gap-3">
          <Pressable
            onPress={() => {
              void handlePickAvatar();
            }}
            disabled={uploadingAvatar}
            className="relative rounded-full p-1 bg-light-surface dark:bg-dark-surface"
          >
            <Avatar uri={profile.avatarUrl} name={name || username} size="xl" />
            <View className="absolute bottom-0 right-0 h-7 w-7 items-center justify-center rounded-full bg-light-primary dark:bg-dark-primary border-2 border-light-surface dark:border-dark-surface">
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color={palette.onPrimary} />
              ) : (
                <Camera size={13} color={palette.onPrimary} />
              )}
            </View>
          </Pressable>
          <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant pb-2 flex-1">
            Tap avatar to upload a new photo
          </Text>
        </View>

        <View className="px-4 gap-4">
          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Display Name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              placeholderTextColor={palette.onSurfaceVariant}
              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 text-sm text-light-on-surface dark:text-dark-on-surface"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Username
            </Text>
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 flex-row items-center gap-1">
              <Text className="text-sm font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                @
              </Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="username"
                placeholderTextColor={palette.onSurfaceVariant}
                className="flex-1 text-sm font-mono text-light-on-surface dark:text-dark-on-surface py-0"
              />
            </View>
          </View>

          <View className="gap-1.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Bio
              </Text>
              <Text className="text-[11px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {bio.length} / 160
              </Text>
            </View>
            <TextInput
              value={bio}
              onChangeText={setBio}
              multiline
              maxLength={160}
              textAlignVertical="top"
              placeholder="Short bio shown on your profile header..."
              placeholderTextColor={palette.onSurfaceVariant}
              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 text-sm text-light-on-surface dark:text-dark-on-surface min-h-[84px]"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              About
            </Text>
            <TextInput
              value={about}
              onChangeText={setAbout}
              multiline
              textAlignVertical="top"
              placeholder="Add extended details for your About tab..."
              placeholderTextColor={palette.onSurfaceVariant}
              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 text-sm text-light-on-surface dark:text-dark-on-surface min-h-[96px]"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Website Link
            </Text>
            <TextInput
              value={link}
              onChangeText={setLink}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://..."
              placeholderTextColor={palette.onSurfaceVariant}
              style={{ color: shared.storyUnviewed }}
              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-3 text-sm"
            />
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
