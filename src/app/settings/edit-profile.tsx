import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera } from 'lucide-react-native';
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
  const [link, setLink] = React.useState('');
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);

  React.useEffect(() => {
    if (!profile) return;
    setName(profile.name || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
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
        link: link.trim() || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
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
        className="flex-1 px-4 pt-6"
        contentContainerStyle={{ paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View className="items-center mb-6">
          <Pressable
            onPress={() => {
              void handlePickAvatar();
            }}
            disabled={uploadingAvatar}
            className="relative"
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
          <Text className="mt-2 text-xs text-zinc-500">Tap photo to change avatar</Text>
        </View>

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
          placeholder="Tell people about yourself..."
          placeholderTextColor="#71717a"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 mb-4 min-h-[88px]"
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
      </ScrollView>
    </Screen>
  );
}
