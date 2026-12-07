import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Globe, Languages } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { profileApi } from '@/lib/profile-api';

const AUTO_TRANSLATE_KEY = 'nebron:auto_translate';

export default function LanguageSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const [autoTranslate, setAutoTranslate] = React.useState(false);

  React.useEffect(() => {
    void AsyncStorage.getItem(AUTO_TRANSLATE_KEY)
      .then((val) => {
        setAutoTranslate(val === 'true');
      })
      .catch(() => undefined);
  }, []);

  const metaQuery = useQuery({
    queryKey: ['meta'],
    queryFn: () => profileApi.getMeta(),
    staleTime: 5 * 60 * 1000,
  });

  const updateLangMutation = useMutation({
    mutationFn: (language: string) => profileApi.updateProfile({ language }),
    onSuccess: (_res, code) => {
      void queryClient.invalidateQueries({ queryKey: ['profile', 'me'] });
      const langName = metaQuery.data?.languages.find((l) => l.code === code)?.name || code;
      showToast('Language Saved', `Interface language set to ${langName}.`, 'success');
    },
    onError: (err: Error) => {
      showToast('Update failed', err.message || 'Could not update language.', 'error');
    },
  });

  const toggleAutoTranslate = (next: boolean) => {
    setAutoTranslate(next);
    void AsyncStorage.setItem(AUTO_TRANSLATE_KEY, String(next)).catch(() => undefined);
  };

  const languages = metaQuery.data?.languages || [
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'ja', name: 'Japanese' },
  ];
  const currentCode = profile?.language || metaQuery.data?.defaultLanguage || 'en';

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <Pressable onPress={() => router.back()} className="p-1">
          <ArrowLeft size={20} color="#71717a" />
        </Pressable>
        <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Language</Text>
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Interface Language
        </Text>
        <View className="mb-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {profileLoading || metaQuery.isLoading ? (
            <ActivityIndicator className="my-6" />
          ) : (
            languages.map((lang, idx) => {
              const selected = currentCode === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  disabled={updateLangMutation.isPending}
                  onPress={() => updateLangMutation.mutate(lang.code)}
                  className={`flex-row items-center justify-between px-4 py-3.5 ${
                    idx > 0 ? 'border-t border-zinc-200 dark:border-zinc-800' : ''
                  }`}
                >
                  <View className="flex-row items-center gap-3">
                    <Globe size={16} color={selected ? '#3b82f6' : '#71717a'} />
                    <View>
                      <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {lang.name}
                      </Text>
                      <Text className="text-xs text-zinc-500 uppercase">{lang.code}</Text>
                    </View>
                  </View>
                  {selected ? <Check size={17} color="#3b82f6" /> : null}
                </Pressable>
              );
            })
          )}
        </View>

        <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
          Translation
        </Text>
        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex-row items-center justify-between gap-3">
          <View className="flex-row items-center gap-3 flex-1">
            <Languages size={18} color="#3b82f6" />
            <View className="flex-1">
              <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Auto-translate messages
              </Text>
              <Text className="text-xs text-zinc-500 mt-0.5">
                Automatically translate chat messages from other languages.
              </Text>
            </View>
          </View>
          <ToggleSwitch value={autoTranslate} onValueChange={toggleAutoTranslate} />
        </View>
      </ScrollView>
    </Screen>
  );
}
