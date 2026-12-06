import * as React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin, Navigation, X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { KeyboardShiftView } from '@/components/ui/KeyboardShiftView';
import { useToast } from '@/components/ui/Toast';
import { locationApi, type LiveDurationMinutes } from '@/lib/location-api';

interface LocationShareModalProps {
  visible: boolean;
  conversationId: string;
  initialMode?: 'static' | 'live';
  onClose: () => void;
}

export function LocationShareModal({
  visible,
  conversationId,
  initialMode = 'static',
  onClose,
}: LocationShareModalProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [mode, setMode] = React.useState<'static' | 'live'>(initialMode);
  const [duration, setDuration] = React.useState<LiveDurationMinutes>(15);
  const [latText, setLatText] = React.useState('28.6139');
  const [lngText, setLngText] = React.useState('77.2090');

  React.useEffect(() => {
    if (visible) setMode(initialMode);
  }, [visible, initialMode]);

  const mutation = useMutation({
    mutationFn: async () => {
      const lat = Number(latText);
      const lng = Number(lngText);
      if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        throw new Error('Enter valid latitude (-90..90) and longitude (-180..180).');
      }
      if (mode === 'live') {
        return locationApi.shareLiveLocation({
          conversationId,
          lat,
          lng,
          durationMinutes: duration,
        });
      }
      return locationApi.shareStaticLocation({ conversationId, lat, lng });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      showToast(mode === 'live' ? 'Live location shared' : 'Location shared', undefined, 'success');
      onClose();
    },
    onError: (err: Error) => {
      showToast('Share failed', err.message || 'Could not share location', 'error');
    },
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardShiftView mode="modal" className="justify-end bg-black/60">
        <Pressable className="flex-1 justify-end" onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 pb-8 gap-4"
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              {mode === 'live' ? (
                <Navigation size={18} color="#10b981" />
              ) : (
                <MapPin size={18} color="#3b82f6" />
              )}
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Share Location
              </Text>
            </View>
            <Pressable onPress={onClose} className="p-1">
              <X size={20} color="#71717a" />
            </Pressable>
          </View>

          <View className="flex-row gap-2">
            {([
              { key: 'static', label: 'Current Pin' },
              { key: 'live', label: 'Live Location' },
            ] as const).map((m) => {
              const active = mode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => setMode(m.key)}
                  className={`flex-1 py-2 rounded-xl border items-center ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-300 dark:border-zinc-800'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {mode === 'live' && (
            <View className="flex-row gap-2">
              {([
                { min: 15, label: '15 min' },
                { min: 60, label: '1 hour' },
                { min: 480, label: '8 hours' },
              ] as const).map((d) => {
                const active = duration === d.min;
                return (
                  <Pressable
                    key={d.min}
                    onPress={() => setDuration(d.min)}
                    className={`flex-1 py-1.5 rounded-lg border items-center ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? 'text-emerald-500' : 'text-zinc-500'
                      }`}
                    >
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <View className="flex-row gap-2">
            <View className="flex-1">
              <Input
                label="Latitude"
                value={latText}
                onChangeText={setLatText}
                keyboardType="numeric"
                placeholder="28.6139"
              />
            </View>
            <View className="flex-1">
              <Input
                label="Longitude"
                value={lngText}
                onChangeText={setLngText}
                keyboardType="numeric"
                placeholder="77.2090"
              />
            </View>
          </View>

          <Button
            title={mode === 'live' ? `Share Live (${duration === 480 ? '8h' : duration === 60 ? '1h' : '15m'})` : 'Send Location'}
            loading={mutation.isPending}
            onPress={() => mutation.mutate()}
          />
        </Pressable>
      </Pressable>
      </KeyboardShiftView>
    </Modal>
  );
}
