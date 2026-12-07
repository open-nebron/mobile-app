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
import { ArrowLeft, CalendarClock, Mail, Plus, Trash2, X } from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/CustomSheet';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { analyticsApi, isCreatorStudioEligible } from '@/lib/analytics-api';
import type { ReportScheduleItem } from '@/types';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export default function ReportsSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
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
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <Text className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Scheduled Reports
          </Text>
        </View>
        {studioEnabled ? (
          <Button size="sm" onPress={() => setCreateOpen(true)}>
            <View className="flex-row items-center gap-1">
              <Plus size={14} color="#71717a" />
              <Text className="text-xs font-semibold text-white dark:text-zinc-950">New</Text>
            </View>
          </Button>
        ) : null}
      </View>

      <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: 40 }}>
        {profileLoading ? (
          <ActivityIndicator className="my-12" />
        ) : !studioEnabled ? (
          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 gap-3">
            <View className="flex-row items-center gap-2">
              <CalendarClock size={18} color="#3b82f6" />
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Creator Studio Required
              </Text>
            </View>
            <Text className="text-xs text-zinc-500 leading-5">
              {profile?.isPrivate
                ? 'Scheduled analytics reports are disabled for private accounts.'
                : 'Enable Creator Studio in Settings to schedule automated weekly or monthly analytics emails.'}
            </Text>
            <Button
              size="sm"
              variant="outline"
              title="Open Creator Studio Settings"
              onPress={() => router.push('/settings/creator-studio' as never)}
            />
          </View>
        ) : schedulesQuery.isLoading ? (
          <ActivityIndicator className="my-12" />
        ) : schedules.length === 0 ? (
          <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 items-center gap-3">
            <CalendarClock size={30} color="#71717a" />
            <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              No scheduled reports yet
            </Text>
            <Text className="text-xs text-zinc-500 text-center">
              Receive weekly or monthly analytics summaries directly to your email.
            </Text>
            <Button
              size="sm"
              title="Create Schedule"
              onPress={() => setCreateOpen(true)}
            />
          </View>
        ) : (
          <View className="gap-3">
            {schedules.map((s) => (
              <View
                key={s.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-3"
              >
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-row items-center gap-2 flex-1 min-w-0">
                    <Mail size={15} color="#3b82f6" />
                    <Text
                      className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex-1"
                      numberOfLines={1}
                    >
                      {s.email}
                    </Text>
                  </View>
                  <ToggleSwitch
                    value={s.active}
                    onValueChange={() => toggleMutation.mutate(s)}
                  />
                </View>

                <View className="flex-row items-center justify-between">
                  <Text className="text-xs text-zinc-500 capitalize">
                    {s.scheduleType} ·{' '}
                    {s.scheduleType === 'weekly'
                      ? `${s.dayOfWeek || 'mon'} at ${s.timeOfDay}`
                      : `Day ${s.dayOfMonth || 1} at ${s.timeOfDay}`}{' '}
                    ({s.timezone})
                  </Text>
                  <Pressable onPress={() => setConfirmDeleteId(s.id)} className="p-1.5">
                    <Trash2 size={15} color="#ef4444" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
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
          <View className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8 gap-3">
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                New Report Schedule
              </Text>
              <Pressable onPress={() => setCreateOpen(false)} className="p-1">
                <X size={20} color="#71717a" />
              </Pressable>
            </View>

            <View className="flex-row gap-2">
              {(['weekly', 'monthly'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setScheduleType(t)}
                  className={`flex-1 py-2 rounded-xl border items-center ${
                    scheduleType === t
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold capitalize ${
                      scheduleType === t ? 'text-white dark:text-zinc-950' : 'text-zinc-500'
                    }`}
                  >
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>

            {scheduleType === 'weekly' ? (
              <View className="flex-row flex-wrap gap-1.5">
                {WEEKDAYS.map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setDayOfWeek(d)}
                    className={`px-3 py-1.5 rounded-lg border ${
                      dayOfWeek === d
                        ? 'border-blue-500 bg-blue-500/15'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold uppercase ${
                        dayOfWeek === d ? 'text-blue-500' : 'text-zinc-500'
                      }`}
                    >
                      {d}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <TextInput
                value={dayOfMonth}
                onChangeText={setDayOfMonth}
                keyboardType="numeric"
                placeholder="Day of month (1-28)"
                placeholderTextColor="#71717a"
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            )}

            <TextInput
              value={timeOfDay}
              onChangeText={setTimeOfDay}
              placeholder="Time (HH:mm, e.g. 09:00)"
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            />

            <TextInput
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Recipient email..."
              placeholderTextColor="#71717a"
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            />

            <Button
              title={createMutation.isPending ? 'Creating...' : 'Create Schedule'}
              disabled={!email.includes('@') || createMutation.isPending}
              loading={createMutation.isPending}
              onPress={() => createMutation.mutate()}
            />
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
