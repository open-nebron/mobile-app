import * as React from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  HelpCircle,
  Mail,
  Send,
  ShieldCheck,
  UserPlus,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { CardListSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import {
  contactsApi,
  getSavedContactsLastSync,
  parseContactsCsvPreview,
  type ContactsUploadResponse,
} from '@/lib/contacts-api';
import { exploreApi } from '@/lib/explore-api';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';

const SAMPLE_CSV = `name,email,phone
Alice Rivera,alice@example.com,+15550101
Bob Chen,bob@example.com,+15550102`;

export default function FindFriendsScreen() {
  const router = useRouter();
  const { palette, shared } = useAppTheme();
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
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
            Find Friends
          </Text>
        </View>
        {lastSyncedIso ? (
          <View className="flex-row items-center gap-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low px-2.5 py-1">
            <Clock size={12} color={palette.onSurfaceVariant} />
            <Text className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {formatDistanceToNow(new Date(lastSyncedIso), { addSuffix: true })}
            </Text>
          </View>
        ) : null}
      </View>

      <ScrollView
        className="flex-1 px-4 pt-2"
        contentContainerStyle={{ paddingBottom: 48, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Privacy Guarantee Note */}
        <View className="flex-row items-start gap-2.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 border border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <ShieldCheck size={17} color={shared.storyUnviewed} style={{ marginTop: 1 }} />
          <Text className="flex-1 text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant leading-4">
            Contacts are hashed with{' '}
            <Text className="font-mono text-light-on-surface dark:text-dark-on-surface">
              SHA-256
            </Text>{' '}
            in memory before matching. Raw emails are never stored.
          </Text>
        </View>

        {/* CSV Match Section */}
        <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-3">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Match from Contacts CSV
            </Text>
            <View className="flex-row items-center gap-2">
              <Pressable onPress={() => setCsvText(SAMPLE_CSV)} className="active:opacity-75">
                <Text
                  style={{ color: shared.storyUnviewed }}
                  className="text-xs font-semibold"
                >
                  Load sample CSV
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setShowGoogleHelp((prev) => !prev)}
                className="w-7 h-7 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center active:opacity-80"
              >
                <HelpCircle size={14} color={palette.onSurfaceVariant} />
              </Pressable>
            </View>
          </View>

          {showGoogleHelp ? (
            <View className="rounded-md bg-light-surface-container dark:bg-dark-surface-container p-3 gap-1">
              <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                Exporting Google Contacts:
              </Text>
              <Text className="text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Open Google Contacts → Export → Google CSV, then paste or fill the CSV rows below (`name,email,phone`).
              </Text>
            </View>
          ) : null}

          <TextInput
            value={csvText}
            onChangeText={setCsvText}
            multiline
            placeholder="Paste CSV rows (name,email)..."
            placeholderTextColor={palette.onSurfaceVariant}
            className="min-h-[92px] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-3 font-mono text-xs text-light-on-surface dark:text-dark-on-surface"
            textAlignVertical="top"
          />

          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-1 min-w-0">
              {previewState.error ? (
                <Text style={{ color: palette.error }} className="text-xs">
                  {previewState.error}
                </Text>
              ) : previewState.preview ? (
                <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {previewState.preview.totalRows} contacts ready
                </Text>
              ) : (
                <Text className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  0 contacts ready
                </Text>
              )}
            </View>

            <Pressable
              disabled={!csvText.trim() || Boolean(previewState.error) || uploading}
              onPress={() => void handleMatchContacts()}
              style={{
                backgroundColor: shared.storyUnviewed,
                opacity: !csvText.trim() || Boolean(previewState.error) || uploading ? 0.5 : 1,
              }}
              className="px-4 py-2 rounded-full items-center justify-center active:opacity-85"
            >
              <Text className="text-xs font-semibold text-dark-on-primary">
                {uploading ? 'Matching...' : 'Find Matches'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Matched Results */}
        {uploadResult ? (
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between px-1">
              <Text className="text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Matched Results ({uploadResult.matched.length})
              </Text>
              {uploadResult.matched.length > 0 ? (
                <Pressable onPress={() => void handleFollowAllMatched()} className="active:opacity-75">
                  <Text
                    style={{ color: shared.storyUnviewed }}
                    className="text-xs font-semibold"
                  >
                    Follow All
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {uploadResult.matched.length === 0 ? (
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4">
                <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  No existing accounts matched those contacts. Invite them below.
                </Text>
              </View>
            ) : (
              uploadResult.matched.map((user) => {
                const isFollowing = followedIds[user.userId] ?? user.isFollowing;
                return (
                  <View
                    key={user.userId}
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3"
                  >
                    <Pressable
                      onPress={() => router.push(`/users/${user.userId}` as never)}
                      className="flex-row items-center gap-3 flex-1 min-w-0"
                    >
                      <Avatar uri={user.avatarUrl} name={user.name || user.username} size="sm" />
                      <View className="flex-1 min-w-0">
                        <View className="flex-row items-center gap-1">
                          <Text
                            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                            numberOfLines={1}
                          >
                            {user.name || user.username}
                          </Text>
                          {user.verified ? <BadgeCheck size={14} color={shared.infoBlue} /> : null}
                        </View>
                        <Text
                          className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                          numberOfLines={1}
                        >
                          @{user.username}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleToggleFollow(user.userId, isFollowing)}
                      style={!isFollowing ? { backgroundColor: shared.storyUnviewed } : undefined}
                      className={`px-3.5 py-2 rounded-full items-center justify-center active:opacity-80 ${
                        isFollowing
                          ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                          : ''
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          isFollowing
                            ? 'text-light-on-surface dark:text-dark-on-surface'
                            : 'text-dark-on-primary'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}

            {uploadResult.unmatchedEmails.length > 0 ? (
              <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 gap-2.5 mt-1">
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Invite to Nebron ({uploadResult.unmatchedEmails.length})
                </Text>
                {uploadResult.unmatchedEmails.slice(0, 8).map((email) => {
                  const sent = knownInvited.has(email.toLowerCase());
                  return (
                    <View key={email} className="flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-2 flex-1 min-w-0">
                        <Mail size={13} color={palette.onSurfaceVariant} />
                        <Text
                          className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant shrink"
                          numberOfLines={1}
                        >
                          {email}
                        </Text>
                      </View>
                      <Pressable
                        disabled={sent || inviteMutation.isPending}
                        onPress={() => inviteMutation.mutate([email])}
                        style={!sent ? { backgroundColor: shared.storyUnviewed } : undefined}
                        className={`flex-row items-center gap-1 rounded-full px-3 py-1.5 ${
                          sent
                            ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                            : ''
                        }`}
                      >
                        <Send
                          size={11}
                          color={sent ? palette.onSurfaceVariant : palette.onPrimary}
                        />
                        <Text
                          className={`text-xs font-semibold ${
                            sent
                              ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              : 'text-dark-on-primary'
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

        {/* Suggested People */}
        <View className="gap-2.5">
          <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Suggested People
          </Text>
          {suggestionsQuery.isLoading ? (
            <CardListSkeleton count={4} />
          ) : suggestions.length === 0 ? (
            <View className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-6 items-center gap-2">
              <UserPlus size={20} color={palette.onSurfaceVariant} />
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No new suggestions right now.
              </Text>
            </View>
          ) : (
            <View className="gap-2">
              {suggestions.map((person) => {
                const isFollowing = followedIds[person.userId] ?? false;
                return (
                  <View
                    key={person.userId}
                    className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low p-3.5 flex-row items-center justify-between gap-3"
                  >
                    <Pressable
                      onPress={() => router.push(`/users/${person.userId}` as never)}
                      className="flex-row items-center gap-3 flex-1 min-w-0"
                    >
                      <Avatar
                        uri={person.avatarUrl}
                        name={person.name || person.username}
                        size="sm"
                      />
                      <View className="flex-1 min-w-0">
                        <View className="flex-row items-center gap-1">
                          <Text
                            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface shrink"
                            numberOfLines={1}
                          >
                            {person.name || person.username}
                          </Text>
                          {person.verified ? (
                            <BadgeCheck size={14} color={shared.infoBlue} />
                          ) : null}
                        </View>
                        <Text
                          className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
                          numberOfLines={1}
                        >
                          @{person.username}
                          {person.contextLabel ? ` · ${person.contextLabel}` : ''}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleToggleFollow(person.userId, isFollowing)}
                      style={isFollowing ? { backgroundColor: shared.storyUnviewed } : undefined}
                      className={`px-3.5 py-2 rounded-full items-center justify-center active:opacity-80 ${
                        isFollowing
                          ? ''
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          isFollowing
                            ? 'text-dark-on-primary'
                            : 'text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </Text>
                    </Pressable>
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
