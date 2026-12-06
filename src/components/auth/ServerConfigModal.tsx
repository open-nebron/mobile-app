import * as React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Server, X } from 'lucide-react-native';
import { useServerStore } from '@/stores/server-store';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import type { ServerConnectionMode } from '@/lib/server-config';

export function ServerConfigModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { config, updateConfig } = useServerStore();
  const [mode, setMode] = React.useState<ServerConnectionMode>(config.mode);
  const [gatewayUrl, setGatewayUrl] = React.useState(config.gatewayUrl);
  const [directHost, setDirectHost] = React.useState(config.directHost);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (visible) {
      setMode(config.mode);
      setGatewayUrl(config.gatewayUrl);
      setDirectHost(config.directHost);
    }
  }, [visible, config]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateConfig({ mode, gatewayUrl, directHost });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/60 justify-center px-5">
        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 gap-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Server size={18} color="#71717a" />
              <Text className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Server Connection
              </Text>
            </View>
            <Pressable onPress={onClose} className="p-1">
              <X size={18} color="#71717a" />
            </Pressable>
          </View>

          <View className="flex-row gap-2">
            {(['direct', 'gateway'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                className={`flex-1 py-2.5 rounded-xl border items-center ${
                  mode === m
                    ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100'
                    : 'border-zinc-300 dark:border-zinc-700'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    mode === m
                      ? 'text-white dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {m === 'direct' ? 'Direct Ports' : 'Tunnel / Gateway'}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === 'gateway' ? (
            <Input
              label="Gateway / Tunnel URL"
              value={gatewayUrl}
              onChangeText={setGatewayUrl}
              placeholder="https://your-tunnel.trycloudflare.com"
              autoCapitalize="none"
              autoCorrect={false}
            />
          ) : (
            <Input
              label="Host / LAN IP (uses ports 4001–4006)"
              value={directHost}
              onChangeText={setDirectHost}
              placeholder="10.0.2.2 or 192.168.x.x"
              autoCapitalize="none"
              autoCorrect={false}
            />
          )}

          <Button title="Save Connection" loading={saving} onPress={handleSave} />
        </View>
      </View>
    </Modal>
  );
}
