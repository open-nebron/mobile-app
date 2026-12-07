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
import { useProfile } from '@/hooks/useProfile';

export default function EditProfileScreen() {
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
    <Screen keyboardAvoiding edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Edit Profile</Text>
        </View>
        <Button
          size="sm"
          title={saveMutation.isPending ? 'Saving...' : 'Save'}
          disabled={saveMutation.isPending}
          onPress={() => saveMutation.mutate()}
        />
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Banner Uploader */}
        <View className="h-32 bg-zinc-200 dark:bg-zinc-900 relative">
          {profile.bannerUrl ? (
            <Image source={{ uri: profile.bannerUrl }} className="w-full h-full" resizeMode="cover" />
          ) : null}
          <View className="absolute bottom-2.5 right-3 flex-row gap-2">
            {profile.bannerUrl ? (
              <Pressable
                disabled={uploadingBanner}
                onPress={() => {
                  void handleRemoveBanner();
                }}
                className="h-8 px-2.5 rounded-full bg-black/70 flex-row items-center gap-1"
              >
                <Trash2 size={13} color="#f87171" />
                <Text className="text-xs font-semibold text-white">Remove</Text>
              </Pressable>
            ) : null}
            <Pressable
              disabled={uploadingBanner}
              onPress={() => {
                void handlePickBanner();
              }}
              className="h-8 px-3 rounded-full bg-black/70 flex-row items-center gap-1.5"
            >
              {uploadingBanner ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <ImagePlus size={13} color="#ffffff" />
              )}
              <Text className="text-xs font-semibold text-white">Banner</Text>
            </Pressable>
          </View>
        </View>

        <View className="px-4 -mt-9 mb-5 items-start">
          <Pressable
            onPress={() => {
              void handlePickAvatar();
            }}
            disabled={uploadingAvatar}
            className="relative rounded-full p-1 bg-white dark:bg-zinc-950"
          >
            <Avatar uri={profile.avatarUrl} name={name || username} size="xl" />
            <View className="absolute bottom-0 right-0 h-8 w-8 items-center justify-center rounded-full bg-zinc-900 dark:bg-zinc-100 border-2 border-white dark:border-zinc-950">
              {uploadingAvatar ? (
                <ActivityIndicator size="small" />
              ) : (
                <Camera size={14} color="#71717a" />
              )}
            </View>
          </Pressable>
        </View>

        <View className="px-4">
          <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            Display Name
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor="#71717a"
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
          />

          <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            Username
          </Text>
          <TextInput
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="username"
            placeholderTextColor="#71717a"
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4"
          />

          <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">Bio</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            multiline
            textAlignVertical="top"
            placeholder="Short bio shown on your profile header..."
            placeholderTextColor="#71717a"
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4 min-h-[80px]"
          />

          <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            About (Extended)
          </Text>
          <TextInput
            value={about}
            onChangeText={setAbout}
            multiline
            textAlignVertical="top"
            placeholder="Tell people more on your About tab..."
            placeholderTextColor="#71717a"
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4 min-h-[96px]"
          />

          <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            Website / Link
          </Text>
          <TextInput
            value={link}
            onChangeText={setLink}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="https://..."
            placeholderTextColor="#71717a"
            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
          />
        </View>
      </ScrollView>
    </Screen>
  );
}
