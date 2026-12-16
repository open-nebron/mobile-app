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
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { listDirectoryApps, type DirectoryAppItem } from '@/lib/bot-interactions-api';
import { useAppTheme } from '@/lib/theme';

const CATEGORIES = ['All', 'Moderation', 'Games', 'Utility', 'AI'];

export default function MobileAppDirectoryScreen() {
  const router = useRouter();
  const { palette, shared } = useAppTheme();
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
      className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3 active:opacity-80"
    >
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <View className="w-11 h-11 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center overflow-hidden">
          {item.avatarUrl ? (
            <Image source={{ uri: item.avatarUrl }} className="w-11 h-11" />
          ) : (
            <Bot size={20} color={shared.storyUnviewed} />
          )}
        </View>
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-1.5">
            <Text
              className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.isVerified ? (
              <CheckCircle2 size={14} color={shared.storyUnviewed} />
            ) : null}
          </View>
          <Text
            className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
            numberOfLines={1}
          >
            {item.installCount} installs · {item.category}
          </Text>
        </View>
      </View>

      <View className="px-3 py-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
        <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
          View
        </Text>
      </View>
    </Pressable>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background gap-2.5">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            App Directory
          </Text>
        </View>

        <View className="flex-row items-center gap-2 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-2">
          <Search size={16} color={palette.onSurfaceVariant} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search bots & integrations..."
            placeholderTextColor={palette.onSurfaceVariant}
            className="flex-1 py-0 text-sm text-light-on-surface dark:text-dark-on-surface"
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={active ? { backgroundColor: shared.storyUnviewed } : undefined}
                className={`rounded-full px-3.5 py-1.5 ${
                  active
                    ? ''
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? 'text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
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
        <View className="pb-3 pt-1">
          <Text className="px-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Featured
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
          >
            {featured.map((f) => (
              <Pressable
                key={`feat-${f.id}`}
                onPress={() => router.push(`/apps/${f.id}` as never)}
                className="w-60 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 gap-2 active:opacity-80"
              >
                <View className="flex-row items-center gap-2.5">
                  <View className="w-10 h-10 rounded-md bg-light-surface-container dark:bg-dark-surface-container items-center justify-center overflow-hidden">
                    {f.avatarUrl ? (
                      <Image source={{ uri: f.avatarUrl }} className="w-10 h-10" />
                    ) : (
                      <Bot size={18} color={shared.storyUnviewed} />
                    )}
                  </View>
                  <View className="flex-1 min-w-0">
                    <Text
                      className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
                      numberOfLines={1}
                    >
                      {f.name}
                    </Text>
                    <Text
                      style={{ color: f.isVerified ? shared.storyUnviewed : palette.secondary }}
                      className="font-mono text-xs"
                      numberOfLines={1}
                    >
                      {f.category}
                      {f.isVerified ? ' · Verified' : ''}
                    </Text>
                  </View>
                </View>
                <Text
                  className="text-xs leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  numberOfLines={2}
                >
                  {f.description || 'Featured Nebron integration'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {appsQuery.isLoading ? (
        <View className="py-12 items-center">
          <ActivityIndicator color={palette.primary} />
        </View>
      ) : (
        <FlatList
          data={apps}
          keyExtractor={(item) => item.id}
          renderItem={renderAppRow}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40, gap: 10 }}
          ListHeaderComponent={
            apps.length > 0 ? (
              <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Directory
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            <View className="mt-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center">
              <Text className="text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
                No public apps matched your filter.
              </Text>
            </View>
          }
        />
      )}
    </Screen>
  );
}
