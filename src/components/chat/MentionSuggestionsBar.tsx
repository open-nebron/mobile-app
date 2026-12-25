import * as React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { socialApi } from '@/lib/social-api';
import type { UserFollowItem } from '@/types';

interface MentionSuggestionsBarProps {
  text: string;
  onSelectUsername: (nextText: string) => void;
  includeEveryone?: boolean;
}

export function MentionSuggestionsBar({
  text,
  onSelectUsername,
  includeEveryone = true,
}: MentionSuggestionsBarProps) {
  const [results, setResults] = React.useState<UserFollowItem[]>([]);

  const activeMatch = React.useMemo(() => {
    const match = text.match(/(?:^|\s)@([a-z0-9_]{0,20})$/i);
    if (!match) return null;
    const query = match[1] ?? '';
    const atIndex = text.lastIndexOf('@');
    if (atIndex < 0) return null;
    return { atIndex, query };
  }, [text]);

  React.useEffect(() => {
    if (!activeMatch) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const users = await socialApi.searchUsers(activeMatch.query || 'a', 5);
        if (!cancelled) setResults(users.slice(0, 5));
      } catch {
        if (!cancelled) setResults([]);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeMatch?.query]);

  const specialMentions = React.useMemo(() => {
    if (!activeMatch || !includeEveryone) return [];
    const q = activeMatch.query.toLowerCase();
    const specials = [
      { key: 'everyone', username: 'everyone', label: '@everyone', desc: 'Notify everyone' },
      { key: 'here', username: 'here', label: '@here', desc: 'Notify active members' },
    ];
    return specials.filter((s) => !q || s.username.startsWith(q));
  }, [activeMatch, includeEveryone]);

  if (!activeMatch || (results.length === 0 && specialMentions.length === 0)) return null;

  return (
    <View className="mb-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 overflow-hidden">
      <ScrollView
        horizontal
        keyboardShouldPersistTaps="always"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 8, paddingVertical: 6, gap: 6 }}
      >
        {specialMentions.map((sp) => (
          <Pressable
            key={sp.key}
            onPress={() => {
              const prefix = text.slice(0, activeMatch.atIndex);
              onSelectUsername(`${prefix}@${sp.username} `);
              setResults([]);
            }}
            className="flex-row items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5"
          >
            <View>
              <Text className="text-xs font-bold text-amber-500">{sp.label}</Text>
              <Text className="text-[10px] text-zinc-400">{sp.desc}</Text>
            </View>
          </Pressable>
        ))}
        {results.map((u) => (
          <Pressable
            key={u.userId}
            onPress={() => {
              const prefix = text.slice(0, activeMatch.atIndex);
              onSelectUsername(`${prefix}@${u.username} `);
              setResults([]);
            }}
            className="flex-row items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 py-1.5"
          >
            <Avatar uri={u.avatarUrl} name={u.name || u.username} size="xs" />
            <View>
              <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {u.name || u.username}
              </Text>
              <Text className="text-[10px] text-zinc-500">@{u.username}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
