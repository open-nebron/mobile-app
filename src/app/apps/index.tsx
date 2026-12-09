import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { listDirectoryApps, type DirectoryAppItem } from '@/lib/bot-interactions-api';

const CATEGORIES = ['All', 'Moderation', 'Games', 'Utility', 'AI'];

export default function MobileAppDirectoryScreen() {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('All');

  const featuredQuery = useQuery({
    queryKey: ['directory', 'featured'],
    queryFn: () => listDirectoryApps({ featured: true, limit: 8 }),
  });

  const appsQuery = useQuery({
    queryKey: ['directory', 'apps', query, category],
    queryFn: () =>
      listDirectoryApps({
        q: query.trim() || undefined,
        category: category === 'All' ? undefined : category,
        limit: 36,
      }),
  });

  const featured = featuredQuery.data?.apps ?? [];
  const apps = appsQuery.data?.apps ?? [];

  const renderAppRow = ({ item }: { item: DirectoryAppItem }) => (
    <Pressable
      onPress={() => router.push(`/apps/${item.id}` as never)}
      className="mx-4 mb-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-4 active:opacity-80"
    >
      <View className="flex-row items-start gap-3">
        <View className="w-11 h-11 rounded-xl bg-indigo-500/15 items-center justify-center overflow-hidden">
          {item.avatarUrl ? (
            <Image source={{ uri: item.avatarUrl }} className="w-11 h-11" />
          ) : (
            <Bot size={20} color="#6366f1" />
          )}
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
              {item.name}
            </Text>
            {item.isVerified ? (
              <CheckCircle2 size={14} color="#10b981" />
            ) : (
              <ShieldAlert size={14} color="#f59e0b" />
            )}
          </View>
          <Text className="text-xs text-zinc-500 dark:text-zinc-400 mt-1" numberOfLines={2}>
            {item.description || 'Nebron bot integration'}
          </Text>
          <View className="flex-row items-center gap-2 mt-2">
            <View className="rounded-full bg-zinc-100 dark:bg-zinc-900 px-2 py-0.5">
              <Text className="text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                {item.category}
              </Text>
            </View>
            <Text className="text-[11px] text-zinc-500">{item.installCount} installs</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );

  return (
    <Screen edges={['top']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
        <Pressable onPress={() => router.back()} className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900">
          <ArrowLeft size={18} color="#71717a" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">App Directory</Text>
          <Text className="text-xs text-zinc-500">Bots & User Apps for Nebron</Text>
        </View>
      </View>

      <View className="px-4 pt-3 pb-2 gap-3">
        <View className="flex-row items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3">
          <Search size={15} color="#71717a" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search apps and bots..."
            placeholderTextColor="#71717a"
            className="flex-1 py-2.5 pl-2 text-sm text-zinc-900 dark:text-zinc-100"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                className={`mr-2 rounded-full px-3.5 py-1.5 ${
                  active ? 'bg-indigo-600' : 'bg-zinc-100 dark:bg-zinc-900'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? 'text-white' : 'text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {featured.length > 0 && !query.trim() && category === 'All' ? (
        <View className="mb-2">
          <View className="flex-row items-center gap-1.5 px-4 py-1.5">
            <Sparkles size={13} color="#f59e0b" />
            <Text className="text-xs font-bold uppercase text-zinc-500">Featured Apps</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
          >
            {featured.map((f) => (
              <Pressable
                key={`feat-${f.id}`}
                onPress={() => router.push(`/apps/${f.id}` as never)}
                className="w-60 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-3.5"
              >
                <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
                  {f.name}
                </Text>
                <Text className="text-xs text-zinc-500 dark:text-zinc-400 mt-1" numberOfLines={2}>
                  {f.description || 'Featured Nebron integration'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {appsQuery.isLoading ? (
        <View className="py-12 items-center">
          <ActivityIndicator />
        </View>
      ) : (
        <FlatList
          data={apps}
          keyExtractor={(item) => item.id}
          renderItem={renderAppRow}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}
          ListEmptyComponent={
            <View className="py-12 items-center px-6">
              <Text className="text-sm text-zinc-500 text-center">
                No public apps matched your filter.
              </Text>
            </View>
          }
        />
      )}
    </Screen>
  );
}
