import * as React from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Camera, Hash, ImagePlus, RotateCcw, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { socialApi } from '@/lib/social-api';
import { detectTrailingSocialToken, replaceTrailingSocialToken } from '@/lib/social-tokens';
import type { MobileFileAsset } from '@/lib/upload-helper';

const DRAFT_KEY = 'nebron:post_draft';
const DRAFT_PROMPT_AGE_MS = 60 * 60 * 1000;
const MAX_POST_CHARS = 500;

export function CreatePostModal({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { showToast } = useToast();
  const [body, setBody] = React.useState('');
  const [asset, setAsset] = React.useState<MobileFileAsset | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [staleDraft, setStaleDraft] = React.useState<string | null>(null);
  const bodyRef = React.useRef(body);
  bodyRef.current = body;

  // Restore draft when modal opens
  React.useEffect(() => {
    if (!visible) return;
    setError(null);
    let active = true;
    void AsyncStorage.getItem(DRAFT_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as { body?: string; savedAt?: number };
        if (!parsed.body?.trim()) return;
        const age = Date.now() - (parsed.savedAt || 0);
        if (age >= DRAFT_PROMPT_AGE_MS && !bodyRef.current.trim()) {
          setStaleDraft(parsed.body);
        } else if (!bodyRef.current.trim()) {
          setBody(parsed.body);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [visible]);

  // Auto-save draft while typing
  React.useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => {
      if (body.trim()) {
        void AsyncStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ body, savedAt: Date.now() })
        ).catch(() => undefined);
      } else {
        void AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
      }
    }, 800);
    return () => clearTimeout(t);
  }, [body, visible]);

  const activeToken = React.useMemo(() => detectTrailingSocialToken(body), [body]);

  const mentionQuery = useQuery({
    queryKey: ['composer-mentions', activeToken?.query || ''],
    queryFn: () => socialApi.searchUsers(activeToken!.query, 6),
    enabled: Boolean(visible && activeToken?.trigger === '@' && activeToken.query.length >= 1),
  });

  const hashtagsQuery = useQuery({
    queryKey: ['composer-hashtags'],
    queryFn: () => socialApi.getTrendingHashtags(15),
    enabled: Boolean(visible && activeToken?.trigger === '#'),
  });

  const matchingHashtags = React.useMemo(() => {
    if (!activeToken || activeToken.trigger !== '#') return [];
    const q = activeToken.query.toLowerCase();
    return (hashtagsQuery.data || [])
      .filter((h) => h.tag.toLowerCase().includes(q))
      .slice(0, 6);
  }, [activeToken, hashtagsQuery.data]);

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

  const capturePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      showToast('Permission required', 'Allow camera access to capture a photo.', 'error');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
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
    if (body.length > MAX_POST_CHARS) {
      setError(`Post exceeds ${MAX_POST_CHARS} character limit.`);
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
      setStaleDraft(null);
      await AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post');
    } finally {
      setSubmitting(false);
    }
  };

  const remaining = MAX_POST_CHARS - body.length;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: '#09090b' }}>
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
            disabled={(!body.trim() && !asset) || remaining < 0 || submitting}
            onPress={() => {
              void handlePublish();
            }}
          />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="p-4 gap-4"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {staleDraft ? (
            <View className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2.5 flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2 flex-1">
                <RotateCcw size={14} color="#3b82f6" />
                <Text className="text-xs text-zinc-600 dark:text-zinc-300 flex-1" numberOfLines={1}>
                  Saved draft available
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={() => {
                    setBody(staleDraft);
                    setStaleDraft(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-zinc-100"
                >
                  <Text className="text-[11px] font-semibold text-white dark:text-zinc-950">
                    Restore
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setStaleDraft(null);
                    void AsyncStorage.removeItem(DRAFT_KEY).catch(() => undefined);
                  }}
                >
                  <X size={14} color="#71717a" />
                </Pressable>
              </View>
            </View>
          ) : null}

          {error ? (
            <View className="rounded-xl bg-red-500/10 border border-red-500/30 p-3">
              <Text className="text-xs text-red-500">{error}</Text>
            </View>
          ) : null}

          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="What's on your mind? Use @mentions or #hashtags..."
            placeholderTextColor="#71717a"
            multiline
            maxLength={MAX_POST_CHARS + 50}
            textAlignVertical="top"
            className="min-h-[140px] text-base text-zinc-900 dark:text-zinc-100"
          />

          {/* Live @mention / #hashtag Autocomplete Suggestions */}
          {activeToken?.trigger === '@' && (mentionQuery.data || []).length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2"
            >
              {(mentionQuery.data || []).map((u) => (
                <Pressable
                  key={u.userId}
                  onPress={() => setBody((prev) => replaceTrailingSocialToken(prev, u.username))}
                  className="flex-row items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5"
                >
                  <Avatar uri={u.avatarUrl} name={u.name || u.username} size="xs" />
                  <Text className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    @{u.username}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {activeToken?.trigger === '#' && matchingHashtags.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2"
            >
              {matchingHashtags.map((h) => (
                <Pressable
                  key={h.tag}
                  onPress={() => setBody((prev) => replaceTrailingSocialToken(prev, h.tag))}
                  className="flex-row items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1.5"
                >
                  <Hash size={12} color="#3b82f6" />
                  <Text className="text-xs font-semibold text-blue-500">{h.tag}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {asset ? (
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
          ) : null}

          <View className="flex-row items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => {
                  void pickImage();
                }}
                className="flex-row items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              >
                <ImagePlus size={17} color="#71717a" />
                <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Photo
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void capturePhoto();
                }}
                className="flex-row items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-900"
              >
                <Camera size={17} color="#71717a" />
                <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Camera
                </Text>
              </Pressable>
            </View>

            <Text
              className={`text-xs font-medium ${
                remaining < 0
                  ? 'text-red-500'
                  : remaining <= 50
                    ? 'text-amber-500'
                    : 'text-zinc-500'
              }`}
            >
              {body.length} / {MAX_POST_CHARS}
            </Text>
          </View>
        </ScrollView>
        </KeyboardShiftView>
      </SafeAreaProvider>
    </Modal>
  );
}
