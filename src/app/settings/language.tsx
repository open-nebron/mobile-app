import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2 } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { profileApi } from '@/lib/profile-api';
import { useAppTheme } from '@/lib/theme';

const AUTO_TRANSLATE_KEY = 'nebron:auto_translate';

export default function LanguageSettingsScreen() {
  const { palette, shared } = useAppTheme();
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
    <Screen edges={['top', 'bottom']} className="bg-light-surface dark:bg-dark-surface">
      {/* TOP BAR */}
      <View className="flex-row items-center gap-2.5 px-4 py-2.5 bg-light-surface dark:bg-dark-surface">
        <Pressable
          onPress={() => router.back()}
          className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center"
          accessibilityLabel="Back to Settings"
        >
          <ArrowLeft size={18} color={palette.onSurface} />
        </Pressable>
        <Text className="text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
          Language & Translation
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 44, gap: 18 }}
      >
        {/* Auto-Translate Toggle */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Auto-translate messages
            </Text>
            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
              Automatically translate posts and DMs into your interface language
            </Text>
          </View>
          <ToggleSwitch value={autoTranslate} onValueChange={toggleAutoTranslate} />
        </View>

        {/* Interface Language List */}
        <View className="gap-1.5">
          <Text className="px-1 text-[11px] font-bold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Interface Language
          </Text>
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low overflow-hidden">
            {profileLoading || metaQuery.isLoading ? (
              <ActivityIndicator className="my-6" color={palette.primary} />
            ) : (
              languages.map((lang, idx) => {
                const selected = currentCode === lang.code;
                return (
                  <Pressable
                    key={lang.code}
                    disabled={updateLangMutation.isPending}
                    onPress={() => updateLangMutation.mutate(lang.code)}
                    className={`flex-row items-center justify-between px-4 py-3 active:opacity-75 ${
                      idx > 0
                        ? 'border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40'
                        : ''
                    }`}
                  >
                    <View>
                      <Text className="text-sm font-medium text-light-on-surface dark:text-dark-on-surface">
                        {lang.name}
                      </Text>
                      <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase mt-0.5">
                        {lang.code}
                      </Text>
                    </View>
                    {selected ? (
                      <CheckCircle2 size={18} color={shared.storyUnviewed} />
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
