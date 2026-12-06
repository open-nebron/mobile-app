import * as React from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus, X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { socialApi } from '@/lib/social-api';
import type { MobileFileAsset } from '@/lib/upload-helper';

export function CreatePostModal({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [body, setBody] = React.useState('');
  const [asset, setAsset] = React.useState<MobileFileAsset | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      const a = result.assets[0];
      setAsset({
        uri: a.uri,
        name: a.fileName,
        mimeType: a.mimeType,
        fileSize: a.fileSize,
      });
    }
  };

  const handlePublish = async () => {
    if (!body.trim() && !asset) {
      setError('Write something or attach a photo.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      let imageKey: string | null = null;
      if (asset) {
        const uploaded = await socialApi.uploadPostImageAsset(asset);
        imageKey = uploaded.objectKey;
      }
      await socialApi.createPost({
        body: body.trim(),
        ...(imageKey ? { imageKey } : {}),
      });
      setBody('');
      setAsset(null);
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="bg-zinc-50 dark:bg-zinc-950">
        <View className="pt-12 pb-3 px-4 border-b border-zinc-200 dark:border-zinc-800 flex-row items-center justify-between bg-white dark:bg-zinc-950">
          <Pressable onPress={onClose} className="p-1">
            <X size={20} color="#71717a" />
          </Pressable>
          <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            New Post
          </Text>
          <Button
            title="Post"
            size="sm"
            loading={submitting}
            onPress={handlePublish}
          />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="p-4 gap-4"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {error && (
            <View className="rounded-xl bg-red-500/10 border border-red-500/30 p-3">
              <Text className="text-xs text-red-500">{error}</Text>
            </View>
          )}

          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Share something with Nebron..."
            placeholderTextColor="#71717a"
            multiline
            maxLength={1000}
            textAlignVertical="top"
            className="min-h-[140px] text-base text-zinc-900 dark:text-zinc-100"
          />

          {asset && (
            <View className="relative rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800">
              <Image
                source={{ uri: asset.uri }}
                className="w-full h-60"
                resizeMode="cover"
              />
              <Pressable
                onPress={() => setAsset(null)}
                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 items-center justify-center"
              >
                <X size={16} color="#ffffff" />
              </Pressable>
            </View>
          )}

          <Pressable
            onPress={pickImage}
            className="flex-row items-center gap-2 self-start px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900"
          >
            <ImagePlus size={18} color="#71717a" />
            <Text className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Add Photo
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardShiftView>
    </Modal>
  );
}
