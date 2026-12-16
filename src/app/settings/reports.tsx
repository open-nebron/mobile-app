import * as React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarClock, Plus, Sparkles, Trash2, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { analyticsApi, isCreatorStudioEligible } from '@/lib/analytics-api';
import { useAppTheme } from '@/lib/theme';
import type { ReportScheduleItem } from '@/types';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export default function ReportsSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
  const { data: profile, isLoading: profileLoading } = useProfile();

  const studioEnabled = isCreatorStudioEligible(profile);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [scheduleType, setScheduleType] = React.useState<'weekly' | 'monthly'>('weekly');
  const [dayOfWeek, setDayOfWeek] = React.useState<(typeof WEEKDAYS)[number]>('mon');
  const [dayOfMonth, setDayOfMonth] = React.useState('1');
  const [timeOfDay, setTimeOfDay] = React.useState('09:00');
  const [email, setEmail] = React.useState('');

  const schedulesQuery = useQuery({
    queryKey: ['report-schedules'],
    queryFn: () => analyticsApi.getReportSchedules(),
    enabled: studioEnabled,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      analyticsApi.createReportSchedule({
        scheduleType,
        ...(scheduleType === 'weekly'
          ? { dayOfWeek }
          : { dayOfMonth: Math.max(1, Math.min(28, Number(dayOfMonth) || 1)) }),
        timeOfDay: timeOfDay.trim() || '09:00',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        email: email.trim(),
      }),
    onSuccess: () => {
      setEmail('');
      setCreateOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['report-schedules'] });
      showToast('Schedule Created', 'Scheduled analytics report saved.', 'success');
    },
    onError: (err: Error) => {
      showToast('Failed', err.message || 'Could not create schedule.', 'error');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (s: ReportScheduleItem) =>
      analyticsApi.updateReportSchedule(s.id, { active: !s.active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report-schedules'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => analyticsApi.deleteReportSchedule(id),
    onSuccess: () => {
      setConfirmDeleteId(null);
      void queryClient.invalidateQueries({ queryKey: ['report-schedules'] });
      showToast('Schedule Deleted', undefined, 'success');
    },
  });

  const schedules = schedulesQuery.data?.schedules || [];

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-4 py-3 bg-light-background dark:bg-dark-background">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Scheduled Reports
          </Text>
        </View>
        {studioEnabled ? (
          <Pressable
            onPress={() => setCreateOpen(true)}
            style={{ backgroundColor: shared.storyUnviewed }}
            className="px-3.5 py-1.5 rounded-full flex-row items-center gap-1 active:opacity-85"
          >
            <Plus size={14} color={palette.onPrimary} />
            <Text className="text-xs font-semibold text-dark-on-primary">New</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 40, gap: 12 }}
      >
        {profileLoading ? (
          <ActivityIndicator className="my-12" color={palette.primary} />
        ) : !studioEnabled ? (
          <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-5 gap-3 border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            <View className="flex-row items-center gap-2">
              <CalendarClock size={18} color={shared.infoBlue} />
              <Text className="text-base font-bold text-light-on-surface dark:text-dark-on-surface">
                Creator Studio Required
              </Text>
            </View>
            <Text className="text-xs leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {profile?.isPrivate
                ? 'Scheduled analytics reports are disabled for private accounts.'
                : 'Enable Creator Studio in Settings to schedule automated weekly or monthly analytics emails.'}
            </Text>
            <Pressable
              onPress={() => router.push('/settings/creator-studio' as never)}
              className="px-4 py-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high self-start active:opacity-80"
            >
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Open Creator Studio Settings
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low px-3.5 py-2.5 flex-row items-center justify-between gap-2 border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                <Sparkles size={15} color={shared.storyUnviewed} />
                <Text
                  className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  numberOfLines={1}
                >
                  Requires Creator Studio
                </Text>
              </View>
              <View className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                <Text
                  style={{ color: shared.storyUnviewed }}
                  className="font-mono text-xs font-medium"
                >
                  Enabled
                </Text>
              </View>
            </View>

            {schedulesQuery.isLoading ? (
              <ActivityIndicator className="my-12" color={palette.primary} />
            ) : schedules.length === 0 ? (
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2.5">
                <View className="w-11 h-11 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high items-center justify-center">
                  <CalendarClock size={20} color={palette.onSurfaceVariant} />
                </View>
                <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface text-center">
                  No scheduled reports yet. Tap + New to add one.
                </Text>
              </View>
            ) : (
              <View className="gap-2.5">
                {schedules.map((s) => {
                  const isWeekly = s.scheduleType === 'weekly';
                  return (
                    <View
                      key={s.id}
                      className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4"
                    >
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1 min-w-0">
                          <View className="flex-row items-center gap-2">
                            {isWeekly ? (
                              <View className="px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container">
                                <Text
                                  style={{ color: shared.storyUnviewed }}
                                  className="font-mono text-xs font-medium"
                                >
                                  Weekly
                                </Text>
                              </View>
                            ) : (
                              <View
                                style={{ backgroundColor: shared.infoBlue }}
                                className="px-2.5 py-0.5 rounded-full"
                              >
                                <Text className="font-mono text-xs font-medium text-white">
                                  Monthly
                                </Text>
                              </View>
                            )}
                            <Text
                              className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant capitalize"
                              numberOfLines={1}
                            >
                              {isWeekly
                                ? `${s.dayOfWeek || 'mon'} · ${s.timeOfDay}`
                                : `Day ${s.dayOfMonth || 1} · ${s.timeOfDay}`}
                            </Text>
                          </View>
                          <Text
                            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface mt-2"
                            numberOfLines={1}
                          >
                            {s.email}
                          </Text>
                        </View>

                        <View className="flex-row items-center gap-2">
                          <ToggleSwitch
                            value={s.active}
                            onValueChange={() => toggleMutation.mutate(s)}
                          />
                          <Pressable
                            onPress={() => setConfirmDeleteId(s.id)}
                            className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
                          >
                            <Trash2 size={14} color={palette.error} />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Create Schedule Modal */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
          <View className="rounded-t-2xl border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low dark:bg-dark-surface-container-low p-5 pb-8 gap-3.5">
            <View className="flex-row items-center justify-between">
              <Text className="text-[17px] font-bold text-light-on-surface dark:text-dark-on-surface">
                New Report Schedule
              </Text>
              <Pressable
                onPress={() => setCreateOpen(false)}
                className="w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
              >
                <X size={16} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>

            <View className="flex-row rounded-full bg-light-surface-container dark:bg-dark-surface-container p-1">
              {([
                { key: 'weekly', label: 'Weekly (Mon–Sun)' },
                { key: 'monthly', label: 'Monthly (Day 1–28)' },
              ] as const).map((t) => {
                const active = scheduleType === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setScheduleType(t.key)}
                    className={`flex-1 py-2 rounded-full items-center ${
                      active
                        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                        : ''
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active
                          ? 'text-light-on-surface dark:text-dark-on-surface'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {scheduleType === 'weekly' ? (
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Day of Week
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {WEEKDAYS.map((d) => {
                    const active = dayOfWeek === d;
                    return (
                      <Pressable
                        key={d}
                        onPress={() => setDayOfWeek(d)}
                        style={active ? { backgroundColor: shared.storyUnviewed } : undefined}
                        className={`px-3 py-1.5 rounded-full ${
                          active
                            ? ''
                            : 'bg-light-surface-container dark:bg-dark-surface-container'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold uppercase ${
                            active
                              ? 'text-dark-on-primary'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {d}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Day of Month (1–28)
                </Text>
                <TextInput
                  value={dayOfMonth}
                  onChangeText={setDayOfMonth}
                  keyboardType="numeric"
                  placeholder="1"
                  placeholderTextColor={palette.onSurfaceVariant}
                  className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
                />
              </View>
            )}

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Time (HH:MM)
              </Text>
              <TextInput
                value={timeOfDay}
                onChangeText={setTimeOfDay}
                placeholder="09:00"
                placeholderTextColor={palette.onSurfaceVariant}
                className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 font-mono text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </View>

            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Recipient Email
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="you@domain.com"
                placeholderTextColor={palette.onSurfaceVariant}
                className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3.5 py-2.5 text-sm text-light-on-surface dark:text-dark-on-surface"
              />
            </View>

            <Pressable
              disabled={!email.includes('@') || createMutation.isPending}
              onPress={() => createMutation.mutate()}
              style={{
                backgroundColor: shared.storyUnviewed,
                opacity: !email.includes('@') || createMutation.isPending ? 0.5 : 1,
              }}
              className="w-full py-3 rounded-full items-center justify-center mt-1"
            >
              <Text className="text-sm font-semibold text-dark-on-primary">
                {createMutation.isPending ? 'Saving...' : 'Save Schedule'}
              </Text>
            </Pressable>
          </View>
        </KeyboardShiftView>
      </Modal>

      <ConfirmModal
        visible={Boolean(confirmDeleteId)}
        title="Delete Schedule?"
        message="Stop sending scheduled reports for this rule?"
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (confirmDeleteId) deleteMutation.mutate(confirmDeleteId);
        }}
        onClose={() => setConfirmDeleteId(null)}
      />
    </Screen>
  );
}
