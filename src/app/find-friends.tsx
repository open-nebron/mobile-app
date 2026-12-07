import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  FileSpreadsheet,
  HelpCircle,
  Mail,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  contactsApi,
  getSavedContactsLastSync,
  parseContactsCsvPreview,
  type ContactsUploadResponse,
} from '@/lib/contacts-api';
import { exploreApi } from '@/lib/explore-api';
import { socialApi } from '@/lib/social-api';

const SAMPLE_CSV = `name,email,phone
Alice Rivera,alice@example.com,+15550101
Bob Chen,bob@example.com,+15550102`;

export default function FindFriendsScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [csvText, setCsvText] = React.useState('');
  const [showGoogleHelp, setShowGoogleHelp] = React.useState(false);
  const [uploadResult, setUploadResult] = React.useState<ContactsUploadResponse | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [followedIds, setFollowedIds] = React.useState<Record<string, boolean>>({});
  const [invitedEmails, setInvitedEmails] = React.useState<Record<string, boolean>>({});
  const [localLastSynced, setLocalLastSynced] = React.useState<string | null>(null);

  React.useEffect(() => {
    void getSavedContactsLastSync().then(setLocalLastSynced);
  }, []);

  const suggestionsQuery = useQuery({
    queryKey: ['find-friends', 'suggestions'],
    queryFn: () => exploreApi.getSuggestions(12),
    staleTime: 60_000,
  });

  const latestSyncQuery = useQuery({
    queryKey: ['contacts-latest-sync'],
    queryFn: () => contactsApi.getLatestSync(),
    staleTime: 60_000,
  });

  const invitesQuery = useQuery({
    queryKey: ['contacts-invites'],
    queryFn: () => contactsApi.listInvites(),
    staleTime: 30_000,
  });

  const previewState = React.useMemo(() => {
    if (!csvText.trim()) return { preview: null, error: null };
    try {
      return { preview: parseContactsCsvPreview(csvText), error: null };
    } catch (err) {
      return {
        preview: null,
        error: err instanceof Error ? err.message : 'Invalid CSV format.',
      };
    }
  }, [csvText]);

  const lastSyncedIso = React.useMemo(() => {
    const dates = [
      uploadResult?.uploadedAt,
      latestSyncQuery.data?.lastUploadedAt,
      localLastSynced,
    ].filter((d): d is string => Boolean(d));
    if (dates.length === 0) return null;
    dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return dates[0];
  }, [latestSyncQuery.data?.lastUploadedAt, localLastSynced, uploadResult?.uploadedAt]);

  const handleToggleFollow = async (userId: string, currentlyFollowing: boolean) => {
    try {
      if (currentlyFollowing) {
        await socialApi.unfollowUser(userId);
      } else {
        await socialApi.followUser(userId, 'find_friends');
      }
      setFollowedIds((prev) => ({ ...prev, [userId]: !currentlyFollowing }));
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    } catch (err) {
      showToast('Action Failed', err instanceof Error ? err.message : 'Please try again.', 'error');
    }
  };

  const handleMatchContacts = async () => {
    if (!csvText.trim() || previewState.error || uploading) return;
    setUploading(true);
    try {
      const res = await contactsApi.uploadCsvText(csvText);
      setUploadResult(res);
      setLocalLastSynced(res.uploadedAt);
      void queryClient.invalidateQueries({ queryKey: ['contacts-latest-sync'] });
      showToast(
        'Contacts Matched',
        `Found ${res.matched.length} ${res.matched.length === 1 ? 'friend' : 'friends'} on Nebron.`,
        'success'
      );
    } catch (err) {
      showToast(
        'Sync Failed',
        err instanceof Error ? err.message : 'Could not match contacts.',
        'error'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFollowAllMatched = async () => {
    if (!uploadResult) return;
    const toFollow = uploadResult.matched.filter((m) => !(followedIds[m.userId] ?? m.isFollowing));
    if (toFollow.length === 0) return;
    try {
      await Promise.all(toFollow.map((u) => socialApi.followUser(u.userId, 'contacts_sync')));
      const next = { ...followedIds };
      toFollow.forEach((u) => {
        next[u.userId] = true;
      });
      setFollowedIds(next);
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      showToast('Followed All', `Followed ${toFollow.length} contacts.`, 'success');
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Could not follow all.', 'error');
    }
  };

  const inviteMutation = useMutation({
    mutationFn: (emails: string[]) => contactsApi.sendInvites(emails),
    onSuccess: (res, emails) => {
      const next = { ...invitedEmails };
      emails.forEach((email) => {
        if (!res.failed.includes(email)) {
          next[email.toLowerCase()] = true;
        }
      });
      setInvitedEmails(next);
      void invitesQuery.refetch();
      showToast(
        res.sent > 0 ? 'Invites Sent' : 'Invite Error',
        res.sent > 0 ? `Sent ${res.sent} invite(s).` : 'Could not deliver invites.',
        res.sent > 0 ? 'success' : 'error'
      );
    },
    onError: (err) => {
      showToast('Invite Failed', err instanceof Error ? err.message : 'Try again.', 'error');
    },
  });

  const knownInvited = React.useMemo(() => {
    const out = new Set<string>();
    Object.entries(invitedEmails).forEach(([email, ok]) => {
      if (ok) out.add(email.toLowerCase());
    });
    (invitesQuery.data || []).forEach((inv) => {
      if (inv.email) out.add(inv.email.toLowerCase());
    });
    return out;
  }, [invitedEmails, invitesQuery.data]);

  const suggestions = suggestionsQuery.data ?? [];

  return (
    <Screen edges={['top', 'bottom']}>
      <View className="h-14 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="p-1.5 -ml-1.5">
            <ArrowLeft size={20} color="#71717a" />
          </Pressable>
          <View>
            <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Find Friends
            </Text>
            <Text className="text-[11px] text-zinc-500">Suggested people & contacts sync</Text>
          </View>
        </View>
        {lastSyncedIso ? (
          <View className="flex-row items-center gap-1 rounded-full bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1">
            <Clock size={12} color="#71717a" />
            <Text className="text-[10px] text-zinc-500">
              {formatDistanceToNow(new Date(lastSyncedIso), { addSuffix: true })}
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView
        className="flex-1 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Privacy Guarantee Note */}
        <View className="mb-4 flex-row items-start gap-2.5 rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-3.5">
          <ShieldCheck size={16} color="#a1a1aa" className="mt-0.5" />
          <Text className="flex-1 text-xs text-zinc-500 leading-4">
            Emails and phone numbers in CSV sync are salted SHA-256 hashed in memory; plaintext contact lists are never stored.
          </Text>
        </View>

        {/* CSV Match Section */}
        <View className="mb-5 rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4 gap-3">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <FileSpreadsheet size={16} color="#a1a1aa" />
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Match from Contacts CSV
              </Text>
            </View>
            <Pressable
              onPress={() => setShowGoogleHelp((prev) => !prev)}
              className="flex-row items-center gap-1 rounded-full bg-zinc-200/80 dark:bg-zinc-800 px-2.5 py-1"
            >
              <HelpCircle size={12} color="#a1a1aa" />
              <Text className="text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                Export guide
              </Text>
            </Pressable>
          </View>

          {showGoogleHelp ? (
            <View className="rounded-xl bg-zinc-200/60 dark:bg-zinc-800/80 p-3 gap-1">
              <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Exporting Google Contacts:
              </Text>
              <Text className="text-[11px] text-zinc-500">
                Open Google Contacts → Export → Google CSV, then paste or fill the CSV rows below (`name,email,phone`).
              </Text>
            </View>
          ) : null}

          <TextInput
            value={csvText}
            onChangeText={setCsvText}
            multiline
            placeholder={SAMPLE_CSV}
            placeholderTextColor="#71717a"
            className="min-h-[96px] rounded-xl bg-white dark:bg-zinc-950 p-3 text-xs text-zinc-900 dark:text-zinc-100"
            textAlignVertical="top"
          />

          <View className="flex-row items-center justify-between gap-2">
            <Pressable
              onPress={() => setCsvText(SAMPLE_CSV)}
              className="rounded-xl bg-zinc-200/80 dark:bg-zinc-800 px-3 py-2"
            >
              <Text className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Load sample CSV
              </Text>
            </Pressable>

            <Button
              size="sm"
              loading={uploading}
              disabled={!csvText.trim() || Boolean(previewState.error)}
              title="Find Matches"
              onPress={() => void handleMatchContacts()}
            />
          </View>

          {previewState.error ? (
            <Text className="text-xs text-red-500">{previewState.error}</Text>
          ) : previewState.preview ? (
            <Text className="text-[11px] text-zinc-500">
              Preview ready: {previewState.preview.totalRows} contact row(s) detected.
            </Text>
          ) : null}
        </View>

        {/* Matched Results */}
        {uploadResult ? (
          <View className="mb-5 rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-4 gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Matched on Nebron ({uploadResult.matched.length})
              </Text>
              {uploadResult.matched.length > 0 ? (
                <Pressable
                  onPress={() => void handleFollowAllMatched()}
                  className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-3 py-1"
                >
                  <Text className="text-[11px] font-semibold text-white dark:text-zinc-950">
                    Follow All
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {uploadResult.matched.length === 0 ? (
              <Text className="text-xs text-zinc-500">
                No existing accounts matched those contacts. Invite them below.
              </Text>
            ) : (
              uploadResult.matched.map((user) => {
                const isFollowing = followedIds[user.userId] ?? user.isFollowing;
                return (
                  <View key={user.userId} className="flex-row items-center justify-between gap-3 py-1">
                    <Pressable
                      onPress={() => router.push(`/users/${user.userId}` as never)}
                      className="flex-row items-center gap-2.5 flex-1 min-w-0"
                    >
                      <Avatar uri={user.avatarUrl} name={user.name || user.username} size="sm" />
                      <View className="flex-1 min-w-0">
                        <View className="flex-row items-center gap-1">
                          <Text
                            className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                            numberOfLines={1}
                          >
                            {user.name || user.username}
                          </Text>
                          {user.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                        </View>
                        <Text className="text-xs text-zinc-500" numberOfLines={1}>
                          @{user.username}
                        </Text>
                      </View>
                    </Pressable>
                    <Button
                      size="sm"
                      variant={isFollowing ? 'outline' : 'primary'}
                      title={isFollowing ? 'Following' : 'Follow'}
                      onPress={() => void handleToggleFollow(user.userId, isFollowing)}
                    />
                  </View>
                );
              })
            )}

            {uploadResult.unmatchedEmails.length > 0 ? (
              <View className="pt-2 border-t border-zinc-200 dark:border-zinc-800 gap-2">
                <Text className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Invite to Nebron ({uploadResult.unmatchedEmails.length})
                </Text>
                {uploadResult.unmatchedEmails.slice(0, 8).map((email) => {
                  const sent = knownInvited.has(email.toLowerCase());
                  return (
                    <View key={email} className="flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-2 flex-1 min-w-0">
                        <Mail size={13} color="#71717a" />
                        <Text className="text-xs text-zinc-500 shrink" numberOfLines={1}>
                          {email}
                        </Text>
                      </View>
                      <Pressable
                        disabled={sent || inviteMutation.isPending}
                        onPress={() => inviteMutation.mutate([email])}
                        className={`flex-row items-center gap-1 rounded-full px-3 py-1 ${
                          sent
                            ? 'bg-zinc-200/70 dark:bg-zinc-800'
                            : 'bg-zinc-900 dark:bg-zinc-100'
                        }`}
                      >
                        <Send size={11} color={sent ? '#71717a' : isDark ? '#18181b' : '#ffffff'} />
                        <Text
                          className={`text-[11px] font-semibold ${
                            sent ? 'text-zinc-500' : 'text-white dark:text-zinc-950'
                          }`}
                        >
                          {sent ? 'Invited' : 'Invite'}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* People You May Know */}
        <View className="mb-2">
          <Text className="mb-2.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Suggested People
          </Text>
          {suggestionsQuery.isLoading ? (
            <ActivityIndicator size="small" color="#71717a" />
          ) : suggestions.length === 0 ? (
            <View className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-900 p-6 items-center gap-1.5">
              <UserPlus size={20} color="#71717a" />
              <Text className="text-xs text-zinc-500">No new suggestions right now.</Text>
            </View>
          ) : (
            <View className="overflow-hidden rounded-2xl bg-zinc-100/80 dark:bg-zinc-900">
              {suggestions.map((person, idx) => {
                const isFollowing = followedIds[person.userId] ?? false;
                return (
                  <View key={person.userId}>
                    {idx > 0 ? (
                      <View className="h-[1px] bg-zinc-200/70 dark:bg-zinc-800/80 ml-[60px]" />
                    ) : null}
                    <View className="flex-row items-center justify-between gap-3 px-3.5 py-3">
                      <Pressable
                        onPress={() => router.push(`/users/${person.userId}` as never)}
                        className="flex-row items-center gap-3 flex-1 min-w-0"
                      >
                        <Avatar
                          uri={person.avatarUrl}
                          name={person.name || person.username}
                          size="md"
                        />
                        <View className="flex-1 min-w-0">
                          <View className="flex-row items-center gap-1">
                            <Text
                              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 shrink"
                              numberOfLines={1}
                            >
                              {person.name || person.username}
                            </Text>
                            {person.verified ? <BadgeCheck size={13} color="#3b82f6" /> : null}
                          </View>
                          <Text className="text-xs text-zinc-500" numberOfLines={1}>
                            @{person.username}
                            {person.contextLabel ? ` · ${person.contextLabel}` : ''}
                          </Text>
                        </View>
                      </Pressable>
                      <Pressable
                        onPress={() => void handleToggleFollow(person.userId, isFollowing)}
                        className={`flex-row items-center gap-1 rounded-full px-3.5 py-1.5 ${
                          isFollowing
                            ? 'bg-zinc-200 dark:bg-zinc-800'
                            : 'bg-zinc-900 dark:bg-zinc-100'
                        }`}
                      >
                        {isFollowing ? (
                          <UserCheck size={13} color="#a1a1aa" />
                        ) : (
                          <UserPlus size={13} color={isDark ? '#18181b' : '#ffffff'} />
                        )}
                        <Text
                          className={`text-xs font-semibold ${
                            isFollowing
                              ? 'text-zinc-700 dark:text-zinc-300'
                              : 'text-white dark:text-zinc-950'
                          }`}
                        >
                          {isFollowing ? 'Following' : 'Follow'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}
