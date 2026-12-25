import * as React from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { ArrowUpCircle } from 'lucide-react-native';

const ADMIN_API_URL = 'https://admin-api.nebron.live';
const SKIPPED_VERSION_KEY = 'nebron_skipped_update_version';
const CHECK_THROTTLE_MS = 60_000;

interface AppUpdatePayload {
  platform: 'android' | 'ios';
  currentVersion: string;
  status: 'up_to_date' | 'optional' | 'force';
  latestVersion: string;
  minSupportedVersion: string;
  downloadUrl: string;
  title: string;
  message: string;
  releaseNotes: string[];
  forceButtonText: string;
  dismissButtonText: string;
  allowSkipVersion: boolean;
}

export function AppUpdateGate() {
  const isDark = useColorScheme() === 'dark';
  const [update, setUpdate] = React.useState<AppUpdatePayload | null>(null);
  const [dismissedForSession, setDismissedForSession] = React.useState(false);
  const lastCheckRef = React.useRef(0);

  const checkForUpdate = React.useCallback(async (force = false) => {
    // Web auto-updates on reload — only check native mobile builds
    if (Platform.OS === 'web') return;
    const now = Date.now();
    if (!force && now - lastCheckRef.current < CHECK_THROTTLE_MS) return;
    lastCheckRef.current = now;

    try {
      const os = Platform.OS === 'ios' ? 'ios' : 'android';
      const version =
        Constants.expoConfig?.version ||
        (Constants.manifest2 as any)?.extra?.expoClient?.version ||
        '1.0.0';

      const res = await fetch(
        `${ADMIN_API_URL}/public/app-update?platform=${os}&version=${encodeURIComponent(version)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as AppUpdatePayload;

      if (data.status === 'up_to_date') {
        setUpdate(null);
        return;
      }

      if (data.status === 'optional' && data.allowSkipVersion) {
        const skipped = await AsyncStorage.getItem(SKIPPED_VERSION_KEY).catch(() => null);
        if (skipped === data.latestVersion) {
          setUpdate(null);
          return;
        }
      }

      setUpdate(data);
      if (data.status === 'force') {
        setDismissedForSession(false);
      }
    } catch {
      // Fail open offline — never block users when unreachable
    }
  }, []);

  React.useEffect(() => {
    void checkForUpdate(true);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkForUpdate(false);
      }
    });
    return () => sub.remove();
  }, [checkForUpdate]);

  if (Platform.OS === 'web' || !update) return null;
  const isForced = update.status === 'force';
  if (!isForced && dismissedForSession) return null;

  const handleUpdatePress = () => {
    if (update.downloadUrl) {
      Linking.openURL(update.downloadUrl).catch(() => undefined);
    }
  };

  const handleLaterPress = () => {
    if (isForced) return;
    setDismissedForSession(true);
  };

  const handleSkipVersion = async () => {
    if (isForced) return;
    await AsyncStorage.setItem(SKIPPED_VERSION_KEY, update.latestVersion).catch(() => undefined);
    setDismissedForSession(true);
  };

  const bgCard = isDark ? '#111114' : '#ffffff';
  const borderCard = isDark ? '#27272a' : '#e4e4e7';
  const textPrimary = isDark ? '#fafafa' : '#09090b';
  const textSecondary = isDark ? '#a1a1aa' : '#52525b';
  const badgeBg = isDark ? '#18181b' : '#f4f4f5';

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!isForced) setDismissedForSession(true);
      }}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.72)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 20,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 380,
            backgroundColor: bgCard,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: borderCard,
            padding: 20,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <ArrowUpCircle size={24} color={isForced ? '#f43f5e' : '#10b981'} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: textPrimary, fontSize: 17, fontWeight: '700' }}>
                {update.title || 'Update available'}
              </Text>
              <Text style={{ color: textSecondary, fontSize: 12, marginTop: 1 }}>
                {isForced ? 'Required to continue' : 'Optional update'}
              </Text>
            </View>
          </View>

          <View
            style={{
              alignSelf: 'flex-start',
              backgroundColor: badgeBg,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 4,
              marginBottom: 12,
            }}
          >
            <Text style={{ color: textSecondary, fontSize: 12, fontWeight: '600' }}>
              v{update.currentVersion} → v{update.latestVersion}
            </Text>
          </View>

          {!!update.message && (
            <Text style={{ color: textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 12 }}>
              {update.message}
            </Text>
          )}

          {update.releaseNotes.length > 0 && (
            <View
              style={{
                backgroundColor: badgeBg,
                borderRadius: 10,
                padding: 12,
                marginBottom: 16,
                gap: 6,
              }}
            >
              {update.releaseNotes.map((note, idx) => (
                <Text key={idx} style={{ color: textPrimary, fontSize: 13, lineHeight: 18 }}>
                  • {note}
                </Text>
              ))}
            </View>
          )}

          <Pressable
            onPress={handleUpdatePress}
            style={{
              backgroundColor: isForced ? '#e11d48' : '#10b981',
              borderRadius: 10,
              paddingVertical: 12,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '700' }}>
              {update.forceButtonText || 'Update now'}
            </Text>
          </Pressable>

          {!isForced && (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 12 }}>
              <Pressable onPress={handleLaterPress} style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                <Text style={{ color: textSecondary, fontSize: 13, fontWeight: '600' }}>
                  {update.dismissButtonText || 'Later'}
                </Text>
              </Pressable>
              {update.allowSkipVersion && (
                <Pressable onPress={() => void handleSkipVersion()} style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                  <Text style={{ color: textSecondary, fontSize: 13 }}>
                    Skip this version
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
