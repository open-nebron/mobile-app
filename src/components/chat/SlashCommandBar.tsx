import * as React from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Terminal, X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  listChannelCommands,
  sendBotInteraction,
  type BotCommandItem,
} from '@/lib/bot-interactions-api';

interface SlashCommandBarProps {
  conversationId?: string | null;
  body: string;
  isEncrypted?: boolean;
  onClearText: () => void;
}

export function SlashCommandBar({
  conversationId,
  body,
  isEncrypted,
  onClearText,
}: SlashCommandBarProps) {
  const { showToast } = useToast();
  const [selectedCmd, setSelectedCmd] = React.useState<BotCommandItem | null>(null);
  const [optionValues, setOptionValues] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  const slashPrefix = React.useMemo(() => {
    if (selectedCmd || !body.startsWith('/')) return null;
    const raw = body.slice(1);
    if (/\s/.test(raw)) return null;
    return raw.toLowerCase();
  }, [body, selectedCmd]);

  const commandsQuery = useQuery({
    queryKey: ['channel-commands', conversationId],
    queryFn: () => listChannelCommands(conversationId!),
    enabled: Boolean(conversationId && !isEncrypted),
    staleTime: 30_000,
  });

  const matches = React.useMemo(() => {
    if (slashPrefix === null) return [];
    return (commandsQuery.data || []).filter(
      (c) =>
        (c.type ?? 'slash') === 'slash' &&
        (c.name.toLowerCase().includes(slashPrefix) ||
          c.description.toLowerCase().includes(slashPrefix))
    );
  }, [slashPrefix, commandsQuery.data]);

  const submitCommand = async () => {
    if (!selectedCmd || !conversationId) return;
    for (const opt of selectedCmd.options || []) {
      if (opt.required && !(optionValues[opt.name] || '').trim()) {
        showToast('Missing option', `${opt.name} is required`, 'error');
        return;
      }
    }
    const coerced: Record<string, unknown> = {};
    for (const opt of selectedCmd.options || []) {
      const val = (optionValues[opt.name] ?? '').trim();
      if (!val) continue;
      if (opt.type === 'integer') {
        const parsedInt = Number.parseInt(val, 10);
        if (Number.isNaN(parsedInt)) {
          showToast('Invalid integer', `${opt.name} must be an integer`, 'error');
          return;
        }
        coerced[opt.name] = parsedInt;
      } else if (opt.type === 'boolean') {
        coerced[opt.name] = val === 'true';
      } else {
        coerced[opt.name] = val;
      }
    }

    setSubmitting(true);
    try {
      await sendBotInteraction({
        type: 'command',
        botId: selectedCmd.botId,
        conversationId,
        commandName: selectedCmd.name,
        options: coerced,
      });
      setSelectedCmd(null);
      setOptionValues({});
      onClearText();
    } catch (err: any) {
      showToast('Command failed', err?.message || 'Could not dispatch slash command', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (selectedCmd) {
    return (
      <View className="mb-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 p-2.5 gap-2">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Terminal size={14} color="#6366f1" />
            <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
              /{selectedCmd.name}
            </Text>
            <Text className="text-[11px] text-zinc-500">by {selectedCmd.botName}</Text>
          </View>
          <Pressable
            onPress={() => {
              setSelectedCmd(null);
              setOptionValues({});
              onClearText();
            }}
            className="p-0.5"
          >
            <X size={14} color="#71717a" />
          </Pressable>
        </View>

        {(selectedCmd.options || []).map((opt) => (
          <View key={opt.name} className="gap-1">
            <Text className="text-[10px] font-medium text-zinc-500">
              {opt.name} ({opt.type === 'integer' ? 'int' : opt.type})
              {opt.required ? ' *' : ''}
            </Text>
            <TextInput
              value={optionValues[opt.name] ?? ''}
              onChangeText={(txt) =>
                setOptionValues((prev) => ({ ...prev, [opt.name]: txt }))
              }
              keyboardType={opt.type === 'integer' ? 'numeric' : 'default'}
              placeholder={
                opt.type === 'user'
                  ? '@username or userId'
                  : opt.type === 'channel'
                    ? '#channel or channelId'
                    : opt.type === 'boolean'
                      ? 'true or false'
                      : opt.description
              }
              placeholderTextColor="#71717a"
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </View>
        ))}

        <Button
          title={submitting ? 'Running...' : `Run /${selectedCmd.name}`}
          size="sm"
          loading={submitting}
          onPress={() => void submitCommand()}
        />
      </View>
    );
  }

  if (slashPrefix === null || matches.length === 0) return null;

  return (
    <ScrollView
      className="max-h-40 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 mb-1.5"
      keyboardShouldPersistTaps="handled"
    >
      {matches.map((cmd) => (
        <Pressable
          key={cmd.id}
          onPress={() => {
            setSelectedCmd(cmd);
            setOptionValues({});
          }}
          className="flex-row items-center justify-between px-3 py-2 border-b border-zinc-200 dark:border-zinc-800"
        >
          <View className="flex-1 mr-2">
            <View className="flex-row items-center gap-1.5">
              <Terminal size={13} color="#6366f1" />
              <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                /{cmd.name}
              </Text>
            </View>
            <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
              {cmd.description}
            </Text>
          </View>
          <Text className="text-[10px] font-semibold text-indigo-500">{cmd.botName}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
