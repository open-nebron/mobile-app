import * as React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Contacts from 'expo-contacts';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react-native';
import { Screen } from '@/components/ui/Screen';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import {
  contactsApi,
  getSavedContactsLastSync,
  type MatchedContactFriend,
} from '@/lib/contacts-api';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';

function escapeCsvCell(value: string): string {
  const cleaned = value.replace(/\r?\n/g, ' ').trim();
  if (cleaned.includes(',') || cleaned.includes('"')) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

export default function FindFriendsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();

  const [permissionState, setPermissionState] = React.useState<
    'checking' | 'granted' | 'denied' | 'blocked'
  >('checking');
  const [syncing, setSyncing] = React.useState(false);
  const [scannedCount, setScannedCount] = React.useState(0);
  const [matched, setMatched] = React.useState<MatchedContactFriend[]>([]);
  const [localLastSynced, setLocalLastSynced] = React.useState<string | null>(null);
  const [followBusyIds, setFollowBusyIds] = React.useState<Record<string, boolean>>({});
  const autoSyncedRef = React.useRef(false);

  const latestSyncQuery = useQuery({
    queryKey: ['contacts-latest-sync'],
    queryFn: () => contactsApi.getLatestSync(),
  });

  React.useEffect(() => {
    void getSavedContactsLastSync().then(setLocalLastSynced);
  }, []);

  const syncDeviceContacts = React.useCallback(
    async (interactive = true) => {
      if (syncing) return;
      try {
        const current = await Contacts.getPermissionsAsync();
        let status = current.status;
        let canAskAgain = current.canAskAgain;

        if (status !== 'granted' && interactive) {
          const req = await Contacts.requestPermissionsAsync();
          status = req.status;
          canAskAgain = req.canAskAgain;
        }

        if (status !== 'granted') {
          setPermissionState(canAskAgain ? 'denied' : 'blocked');
          return;
        }

        setPermissionState('granted');
        setSyncing(true);

        const { data } = await Contacts.getContactsAsync({
          fields: [Contacts.Fields.Name, Contacts.Fields.Emails, Contacts.Fields.PhoneNumbers],
        });

        const rows: string[] = ['name,email,phone'];
        let contactCount = 0;

        for (const c of data || []) {
          const name = (c.name || `${c.firstName || ''} ${c.lastName || ''}`).trim();
          const email = c.emails?.[0]?.email?.trim() || '';
          const phone = c.phoneNumbers?.[0]?.number?.replace(/[^+\d]/g, '') || '';
          if (!email && !phone) continue;
          contactCount += 1;
          rows.push(`${escapeCsvCell(name)},${escapeCsvCell(email)},${escapeCsvCell(phone)}`);
          if (contactCount >= 4999) break;
        }

        setScannedCount(contactCount);

        if (contactCount === 0) {
          setMatched([]);
          showToast('No contacts found', 'No phone numbers or emails found on this device.');
          return;
        }

        const res = await contactsApi.uploadCsvText(rows.join('\n'));
        setMatched(res.matched || []);
        setLocalLastSynced(res.uploadedAt);
        void queryClient.invalidateQueries({ queryKey: ['contacts-latest-sync'] });
        showToast(
          'Contacts synced',
          `Found ${res.matched?.length || 0} friend${res.matched?.length === 1 ? '' : 's'} on Nebron.`,
          'success'
        );
      } catch (err) {
        showToast(
          'Sync failed',
          err instanceof Error ? err.message : 'Could not sync device contacts.',
          'error'
        );
      } finally {
        setSyncing(false);
      }
    },
    [syncing, queryClient, showToast]
  );

  // Automatically request permission and match contacts on open.
  React.useEffect(() => {
    if (autoSyncedRef.current) return;
    autoSyncedRef.current = true;
    void syncDeviceContacts(true);
  }, [syncDeviceContacts]);

  const handleToggleFollow = async (friend: MatchedContactFriend) => {
    if (followBusyIds[friend.userId]) return;
    setFollowBusyIds((prev) => ({ ...prev, [friend.userId]: true }));
    try {
      if (friend.isFollowing) {
        await socialApi.unfollowUser(friend.userId);
      } else {
        await socialApi.followUser(friend.userId);
      }
      setMatched((prev) =>
        prev.map((m) =>
          m.userId === friend.userId ? { ...m, isFollowing: !friend.isFollowing } : m
        )
      );
    } catch (err) {
      showToast(
        'Action failed',
        err instanceof Error ? err.message : 'Could not update follow status.',
        'error'
      );
    } finally {
      setFollowBusyIds((prev) => ({ ...prev, [friend.userId]: false }));
    }
  };

  const lastSyncedIso = latestSyncQuery.data?.lastUploadedAt || localLastSynced;
  const lastSyncedLabel = lastSyncedIso
    ? formatDistanceToNowStrict(new Date(lastSyncedIso), { addSuffix: true })
    : null;

  return (
    <Screen edges={['top', 'bottom', 'left', 'right']}>
      {/* Header */}
      <View className="px-4 py-3 bg-light-background dark:bg-dark-background flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
          >
            <ArrowLeft size={18} color={palette.onSurface} />
          </Pressable>
          <View>
            <Text className="text-[17px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface">
              Find Friends
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {lastSyncedLabel ? `Synced ${lastSyncedLabel}` : 'Automatic contact matching'}
            </Text>
          </View>
        </View>

        {permissionState === 'granted' && (
          <Pressable
            disabled={syncing}
            onPress={() => void syncDeviceContacts(true)}
            className="flex-row items-center gap-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high px-3 py-1.5 active:opacity-80"
          >
            <RefreshCw size={13} color={palette.onSurface} />
            <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
              {syncing ? 'Syncing…' : 'Sync'}
            </Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={matched}
        keyExtractor={(item) => item.userId}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 40, gap: 10 }}
        refreshControl={
          <RefreshControl
            refreshing={syncing}
            onRefresh={() => void syncDeviceContacts(true)}
          />
        }
        ListHeaderComponent={
          <View className="gap-3 mb-2">
            {/* Privacy note */}
            <View className="rounded-2xl bg-[#1a1a1c] px-3.5 py-3 flex-row items-center gap-2.5">
              <ShieldCheck size={18} color="#34d399" />
              <Text className="flex-1 text-xs text-zinc-300 leading-4">
                Your contacts are hashed before matching and never stored in plaintext.
              </Text>
            </View>

            {/* Permission denied / blocked prompt */}
            {permissionState === 'denied' || permissionState === 'blocked' ? (
              <View className="rounded-2xl bg-[#1a1a1c] p-5 items-center gap-3">
                <View className="w-12 h-12 rounded-full bg-indigo-500/15 items-center justify-center">
                  <Users size={22} color="#818cf8" />
                </View>
                <Text className="text-sm font-semibold text-white text-center">
                  Allow access to your contacts
                </Text>
                <Text className="text-xs text-zinc-400 text-center leading-4">
                  Nebron automatically finds friends from your phone contacts so you don&apos;t have to upload anything manually.
                </Text>
                <Pressable
                  onPress={() => {
                    if (permissionState === 'blocked') {
                      void Linking.openSettings();
                    } else {
                      void syncDeviceContacts(true);
                    }
                  }}
                  className="mt-1 rounded-full bg-indigo-600 px-5 py-2.5 active:opacity-85"
                >
                  <Text className="text-xs font-semibold text-white">
                    {permissionState === 'blocked' ? 'Open Settings' : 'Allow & Sync Contacts'}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {/* Syncing indicator */}
            {syncing && (
              <View className="rounded-2xl bg-[#1a1a1c] px-4 py-3.5 flex-row items-center gap-3">
                <ActivityIndicator size="small" color="#818cf8" />
                <Text className="text-xs font-medium text-zinc-200">
                  Scanning your device contacts…
                </Text>
              </View>
            )}

            {matched.length > 0 && (
              <Text className="px-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                On Nebron · {matched.length}
                {scannedCount > 0 ? ` (from ${scannedCount} contacts)` : ''}
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          !syncing && permissionState === 'granted' ? (
            <View className="rounded-2xl bg-[#1a1a1c] p-6 items-center gap-2">
              <View className="w-11 h-11 rounded-full bg-white/5 items-center justify-center mb-1">
                <UserPlus size={20} color={shared.storyUnviewed} />
              </View>
              <Text className="text-sm font-semibold text-white">
                No contacts on Nebron yet
              </Text>
              <Text className="text-xs text-zinc-400 text-center leading-4">
                {scannedCount > 0
                  ? `Scanned ${scannedCount} contacts. Pull down to check again anytime.`
                  : 'Pull down to sync your phone contacts.'}
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const displayName = item.name || item.username;
          const busy = Boolean(followBusyIds[item.userId]);
          return (
            <View className="rounded-2xl bg-[#1a1a1c] p-3.5 flex-row items-center justify-between gap-3">
              <Pressable
                onPress={() => router.push(`/users/${item.userId}` as never)}
                className="flex-row items-center gap-3 flex-1 min-w-0"
              >
                <Avatar uri={item.avatarUrl} name={displayName} size="md" />
                <View className="flex-1 min-w-0">
                  <View className="flex-row items-center gap-1">
                    <Text
                      className="text-sm font-semibold text-white shrink"
                      numberOfLines={1}
                    >
                      {displayName}
                    </Text>
                    {item.verified && <BadgeCheck size={14} color={shared.infoBlue} />}
                  </View>
                  <Text className="text-xs text-zinc-400 mt-0.5" numberOfLines={1}>
                    @{item.username}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                disabled={busy}
                onPress={() => void handleToggleFollow(item)}
                className={`rounded-full px-3.5 py-1.5 flex-row items-center gap-1 active:opacity-80 ${
                  item.isFollowing ? 'bg-white/10' : 'bg-indigo-600'
                }`}
              >
                {item.isFollowing && <Check size={13} color="#e4e4e7" />}
                <Text className="text-xs font-semibold text-white">
                  {busy ? '…' : item.isFollowing ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
            </View>
          );
        }}
      />
    </Screen>
  );
}
