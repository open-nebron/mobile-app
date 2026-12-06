import * as React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SmilePlus, X } from 'lucide-react-native';

const EMOJI_GROUPS: Record<string, string[]> = {
  Smileys: [
    '😀', '😄', '😁', '😂', '🤣', '😊', '😍', '🥰',
    '😘', '😎', '🤩', '🥳', '🤔', '😅', '😭', '😤',
    '😡', '🤯', '😴', '🙄', '😬', '🫠', '🤫', '🫡',
  ],
  Reactions: [
    '👍', '👎', '❤️', '🧡', '💛', '💚', '💙', '💜',
    '🔥', '✨', '💯', '🎉', '🚀', '👏', '🙏', '🙌',
    '🤝', '💪', '👀', '💀', '✅', '❌', '⚡', '💎',
  ],
};

interface EmojiPickerModalProps {
  visible: boolean;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export function EmojiPickerModal({ visible, onSelect, onClose }: EmojiPickerModalProps) {
  const [tab, setTab] = React.useState<'Smileys' | 'Reactions'>('Smileys');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/60" onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 pb-8 gap-3"
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <SmilePlus size={18} color="#71717a" />
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Insert Emoji
              </Text>
            </View>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <View className="flex-row gap-2">
            {(['Smileys', 'Reactions'] as const).map((k) => {
              const active = tab === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setTab(k)}
                  className={`px-3 py-1.5 rounded-full border ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {k}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} className="max-h-60">
            <View className="flex-row flex-wrap gap-2 py-1">
              {EMOJI_GROUPS[tab].map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    onSelect(emoji);
                    onClose();
                  }}
                  className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-900 items-center justify-center active:opacity-75"
                >
                  <Text className="text-2xl">{emoji}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
