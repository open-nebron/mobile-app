import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Hash, Shield, Terminal, User, X } from 'lucide-react-native';
import {
  canExecuteBotCommand,
  listChannelCommands,
  requestCommandAutocomplete,
  sendBotInteraction,
  type BotCommandItem,
  type BotCommandOptionChoice,
  type BotCommandOptionItem,
} from '@/lib/bot-interactions-api';
import { spacesApi } from '@/lib/spaces-api';

type SpaceMember = NonNullable<
  Awaited<ReturnType<typeof spacesApi.listMembers>>['members']
>[number];

interface SlashCommandBarProps {
  conversationId?: string | null;
  spaceId?: string | null;
  userPermissions?: string | null;
  isSpaceOwner?: boolean;
  body: string;
  isEncrypted?: boolean;
  onClearText: () => void;
}

function normalizeOptionType(type?: string): string {
  return String(type || 'STRING').toUpperCase();
}

function areRequiredOptionsFilled(
  command: BotCommandItem,
  values: Record<string, string>
): boolean {
  for (const opt of command.options || []) {
    if (!opt.required) continue;
    const rawVal = (values[opt.name] ?? '').trim();
    if (!rawVal) return false;
    const kind = normalizeOptionType(opt.type);
    if (kind === 'INTEGER' && !/^-?\d+$/.test(rawVal)) return false;
    if (kind === 'NUMBER' && (Number.isNaN(Number(rawVal)) || rawVal === '-' || rawVal === '.')) {
      return false;
    }
  }
  return true;
}

export function SlashCommandBar({
  conversationId,
  spaceId,
  userPermissions,
  isSpaceOwner = false,
  body,
  isEncrypted = false,
  onClearText,
}: SlashCommandBarProps) {
  const [selectedCmd, setSelectedCmd] = useState<BotCommandItem | null>(null);
  const [optionValues, setOptionValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const slashPrefix = useMemo(() => {
    if (selectedCmd || isEncrypted || !body.startsWith('/')) return null;
    if (body.includes('\n') || body.includes(' ')) return null;
    return body.slice(1).toLowerCase();
  }, [body, isEncrypted, selectedCmd]);

  const commandsQuery = useQuery({
    queryKey: ['channel-commands', conversationId],
    queryFn: () => listChannelCommands(conversationId!),
    enabled: Boolean(conversationId && !isEncrypted && slashPrefix !== null),
    staleTime: 15_000,
  });

  const matchingCommands = useMemo(() => {
    if (slashPrefix === null) return [];
    const list = commandsQuery.data ?? [];
    return list
      .filter(
        (c) =>
          c.name.toLowerCase().startsWith(slashPrefix) &&
          canExecuteBotCommand(c, userPermissions, isSpaceOwner)
      )
      .slice(0, 6);
  }, [commandsQuery.data, slashPrefix, userPermissions, isSpaceOwner]);

  const needsMembers = useMemo(
    () => Boolean(selectedCmd?.options?.some((o) => normalizeOptionType(o.type) === 'USER')),
    [selectedCmd]
  );
  const needsSpaceDetail = useMemo(
    () =>
      Boolean(
        selectedCmd?.options?.some((o) => {
          const t = normalizeOptionType(o.type);
          return t === 'CHANNEL' || t === 'ROLE';
        })
      ),
    [selectedCmd]
  );

  const membersQuery = useQuery({
    queryKey: ['slash-space-members', spaceId],
    queryFn: () => spacesApi.listMembers(spaceId!, { limit: 100 }),
    enabled: Boolean(spaceId && needsMembers),
    staleTime: 30_000,
  });

  const spaceDetailQuery = useQuery({
    queryKey: ['slash-space-detail', spaceId],
    queryFn: () => spacesApi.getSpaceDetail(spaceId!),
    enabled: Boolean(spaceId && needsSpaceDetail),
    staleTime: 30_000,
  });

  const members = useMemo(
    () => membersQuery.data?.members || membersQuery.data?.data || [],
    [membersQuery.data]
  );
  const textChannels = useMemo(
    () => (spaceDetailQuery.data?.channels || []).filter((c) => c.kind === 'text'),
    [spaceDetailQuery.data]
  );
  const roles = useMemo(() => spaceDetailQuery.data?.roles || [], [spaceDetailQuery.data]);

  const submitCommand = async () => {
    if (!selectedCmd || !conversationId) return;
    const coerced: Record<string, unknown> = {};
    for (const opt of selectedCmd.options || []) {
      const raw = (optionValues[opt.name] ?? '').trim();
      const kind = normalizeOptionType(opt.type);
      if (!raw) {
        if (opt.required) {
          Alert.alert('Missing Option', `Option "${opt.name}" is required.`);
          return;
        }
        continue;
      }
      if (kind === 'INTEGER') {
        if (!/^-?\d+$/.test(raw)) {
          Alert.alert('Invalid Integer', `Option "${opt.name}" expects a whole number.`);
          return;
        }
        coerced[opt.name] = Number.parseInt(raw, 10);
      } else if (kind === 'NUMBER') {
        const parsed = Number(raw);
        if (Number.isNaN(parsed)) {
          Alert.alert('Invalid Number', `Option "${opt.name}" expects a number.`);
          return;
        }
        coerced[opt.name] = parsed;
      } else if (kind === 'BOOLEAN') {
        coerced[opt.name] = raw === 'true';
      } else {
        coerced[opt.name] = raw;
      }
    }

    setSubmitting(true);
    try {
      await sendBotInteraction({
        type: 'COMMAND_EXECUTE',
        botId: selectedCmd.botId,
        conversationId,
        ...(spaceId ? { spaceId } : {}),
        commandId: selectedCmd.id,
        commandName: selectedCmd.name,
        options: coerced,
      });
      setSelectedCmd(null);
      setOptionValues({});
      onClearText();
    } catch (err: any) {
      Alert.alert('Command Failed', err?.message || 'Could not dispatch slash command.');
    } finally {
      setSubmitting(false);
    }
  };

  if (selectedCmd && !isEncrypted && conversationId) {
    const canRun = !submitting && areRequiredOptionsFilled(selectedCmd, optionValues);
    return (
      <View
        className="mb-2 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-zinc-50 dark:bg-zinc-900 p-2.5 gap-2"
        testID="slash-command-form"
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Terminal size={14} color="#6366f1" />
            <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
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
          >
            <X size={16} color="#71717a" />
          </Pressable>
        </View>

        {selectedCmd.options?.map((opt) => (
          <MobileSlashOptionField
            key={opt.name}
            opt={opt}
            command={selectedCmd}
            conversationId={conversationId}
            value={optionValues[opt.name] ?? ''}
            allValues={optionValues}
            onChange={(v) => setOptionValues((prev) => ({ ...prev, [opt.name]: v }))}
            members={members}
            membersLoading={membersQuery.isLoading}
            textChannels={textChannels}
            roles={roles}
            hasSpaceContext={Boolean(spaceId)}
          />
        ))}

        <Pressable
          onPress={submitCommand}
          disabled={!canRun}
          testID="slash-run-button"
          className={`rounded-lg py-2 items-center ${
            canRun ? 'bg-indigo-600' : 'bg-zinc-300 dark:bg-zinc-700'
          }`}
        >
          <Text className="text-xs font-semibold text-white">
            {submitting ? 'Running...' : `Run /${selectedCmd.name}`}
          </Text>
        </Pressable>
      </View>
    );
  }

  if (matchingCommands.length === 0) return null;

  return (
    <View className="mb-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
      {matchingCommands.map((cmd) => (
        <Pressable
          key={`${cmd.botId}-${cmd.id}`}
          onPress={() => {
            setSelectedCmd(cmd);
            setOptionValues({});
          }}
          className="px-3 py-2 flex-row items-center justify-between border-b border-zinc-100 dark:border-zinc-800 last:border-b-0"
        >
          <View className="flex-row items-center gap-2 flex-1 pr-2">
            <Terminal size={14} color="#6366f1" />
            <View className="flex-1">
              <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                /{cmd.name}
              </Text>
              <Text className="text-[11px] text-zinc-500" numberOfLines={1}>
                {cmd.description}
              </Text>
            </View>
          </View>
          <Text className="text-[11px] font-medium text-indigo-500">{cmd.botName}</Text>
        </Pressable>
      ))}
    </View>
  );
}

interface MobileSlashOptionFieldProps {
  opt: BotCommandOptionItem;
  command: BotCommandItem;
  conversationId: string;
  value: string;
  allValues: Record<string, string>;
  onChange: (val: string) => void;
  members: SpaceMember[];
  membersLoading: boolean;
  textChannels: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string }>;
  hasSpaceContext: boolean;
}

function MobileSlashOptionField({
  opt,
  command,
  conversationId,
  value,
  allValues,
  onChange,
  members,
  membersLoading,
  textChannels,
  roles,
  hasSpaceContext,
}: MobileSlashOptionFieldProps) {
  const kind = normalizeOptionType(opt.type);
  const labelSuffix = kind === 'INTEGER' ? 'int' : kind.toLowerCase();
  const [openPicker, setOpenPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [autocompleteFocused, setAutocompleteFocused] = useState(false);
  const [autocompleteLoading, setAutocompleteLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<BotCommandOptionChoice[]>([]);

  useEffect(() => {
    if (!opt.autocomplete || !autocompleteFocused) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setAutocompleteLoading(true);
      const choices = await requestCommandAutocomplete({
        botId: command.botId,
        conversationId,
        commandId: command.id,
        commandName: command.name,
        focusedOption: opt.name,
        focusedValue: value,
        options: allValues,
      });
      if (!cancelled) {
        setSuggestions(choices);
        setAutocompleteLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    opt.autocomplete,
    opt.name,
    autocompleteFocused,
    value,
    command.botId,
    command.id,
    command.name,
    conversationId,
    allValues,
  ]);

  if (kind === 'BOOLEAN') {
    const isTrue = value === 'true';
    return (
      <View className="flex-row items-center justify-between rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5">
        <Text className="text-[11px] text-zinc-700 dark:text-zinc-200 font-medium">
          {opt.name} (boolean){opt.required ? ' *' : ''}
        </Text>
        <View className="flex-row items-center gap-2">
          <Text className="text-[11px] text-zinc-500">
            {value === '' ? 'Unset' : isTrue ? 'True' : 'False'}
          </Text>
          <Switch
            value={isTrue}
            onValueChange={(next) => onChange(next ? 'true' : 'false')}
            trackColor={{ false: '#d4d4d8', true: '#6366f1' }}
          />
        </View>
      </View>
    );
  }

  if (kind === 'USER') {
    const selectedMember = members.find((m) => m.userId === value);
    const filtered = members
      .filter((m) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          (m.nickname || m.name || '').toLowerCase().includes(q) ||
          (m.username || '').toLowerCase().includes(q) ||
          m.userId.toLowerCase().includes(q)
        );
      })
      .slice(0, 20);

    return (
      <View className="gap-1">
        <Text className="text-[10px] text-zinc-500 font-medium">
          {opt.name} (user){opt.required ? ' *' : ''}
        </Text>
        <Pressable
          onPress={() => setOpenPicker((p) => !p)}
          className="flex-row items-center justify-between rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2"
        >
          <View className="flex-row items-center gap-1.5 flex-1">
            <User size={13} color="#71717a" />
            <Text className="text-xs text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
              {selectedMember
                ? `${selectedMember.nickname || selectedMember.name || selectedMember.username || selectedMember.userId}${
                    selectedMember.username ? ` (@${selectedMember.username})` : ''
                  }`
                : value || (hasSpaceContext ? 'Select member...' : 'No space context')}
            </Text>
          </View>
          <ChevronDown size={14} color="#71717a" />
        </Pressable>

        {openPicker && (
          <View className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-1.5 gap-1">
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search space members..."
              placeholderTextColor="#9ca3af"
              className="rounded border border-zinc-200 dark:border-zinc-800 px-2 py-1 text-xs text-zinc-900 dark:text-zinc-100"
            />
            <ScrollView style={{ maxHeight: 140 }} nestedScrollEnabled>
              {membersLoading ? (
                <View className="py-2 items-center">
                  <ActivityIndicator size="small" />
                </View>
              ) : filtered.length === 0 ? (
                <Text className="text-[11px] text-zinc-500 px-2 py-1.5">
                  No matching members
                </Text>
              ) : (
                filtered.map((m) => (
                  <Pressable
                    key={m.userId}
                    onPress={() => {
                      onChange(m.userId);
                      setOpenPicker(false);
                      setSearch('');
                    }}
                    className="flex-row items-center justify-between px-2 py-1.5 rounded"
                  >
                    <Text className="text-xs text-zinc-900 dark:text-zinc-100">
                      {m.nickname || m.name || m.username || m.userId}
                    </Text>
                    {m.username && (
                      <Text className="text-[10px] text-zinc-500">@{m.username}</Text>
                    )}
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        )}
      </View>
    );
  }

  if (kind === 'CHANNEL' || kind === 'ROLE' || (Array.isArray(opt.choices) && opt.choices.length > 0)) {
    const items: Array<{ label: string; val: string }> =
      kind === 'CHANNEL'
        ? textChannels.map((c) => ({ label: `#${c.name}`, val: c.id }))
        : kind === 'ROLE'
          ? roles.map((r) => ({ label: r.name, val: r.id }))
          : (opt.choices || []).map((c) => ({ label: c.name, val: String(c.value) }));

    const selectedLabel = items.find((i) => i.val === value)?.label;

    return (
      <View className="gap-1">
        <Text className="text-[10px] text-zinc-500 font-medium">
          {opt.name} ({labelSuffix}){opt.required ? ' *' : ''}
        </Text>
        <Pressable
          onPress={() => setOpenPicker((p) => !p)}
          className="flex-row items-center justify-between rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2"
        >
          <View className="flex-row items-center gap-1.5 flex-1">
            {kind === 'CHANNEL' ? (
              <Hash size={13} color="#71717a" />
            ) : kind === 'ROLE' ? (
              <Shield size={13} color="#71717a" />
            ) : null}
            <Text className="text-xs text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
              {selectedLabel || value || `Select ${opt.name}...`}
            </Text>
          </View>
          <ChevronDown size={14} color="#71717a" />
        </Pressable>
        {openPicker && (
          <ScrollView
            style={{ maxHeight: 140 }}
            nestedScrollEnabled
            className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-1"
          >
            {items.length === 0 ? (
              <Text className="text-[11px] text-zinc-500 px-2 py-1.5">
                No options available
              </Text>
            ) : (
              items.map((item) => (
                <Pressable
                  key={item.val}
                  onPress={() => {
                    onChange(item.val);
                    setOpenPicker(false);
                  }}
                  className="px-2 py-1.5 rounded"
                >
                  <Text className="text-xs text-zinc-900 dark:text-zinc-100">{item.label}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        )}
      </View>
    );
  }

  return (
    <View className="gap-1">
      <Text className="text-[10px] text-zinc-500 font-medium">
        {opt.name} ({opt.autocomplete ? 'autocomplete' : labelSuffix})
        {opt.required ? ' *' : ''}
      </Text>
      <TextInput
        value={value}
        onFocus={() => setAutocompleteFocused(true)}
        onBlur={() => setTimeout(() => setAutocompleteFocused(false), 180)}
        onChangeText={(next) => {
          if (kind === 'INTEGER') {
            if (next === '' || /^-?\d*$/.test(next)) onChange(next);
            return;
          }
          if (kind === 'NUMBER') {
            if (next === '' || /^-?\d*\.?\d*$/.test(next)) onChange(next);
            return;
          }
          onChange(next);
        }}
        keyboardType={
          kind === 'INTEGER' ? 'numeric' : kind === 'NUMBER' ? 'decimal-pad' : 'default'
        }
        placeholder={opt.description || 'Type value...'}
        placeholderTextColor="#9ca3af"
        className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
      />
      {opt.autocomplete && autocompleteFocused && (autocompleteLoading || suggestions.length > 0) && (
        <ScrollView
          style={{ maxHeight: 130 }}
          nestedScrollEnabled
          className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-1"
        >
          {autocompleteLoading && suggestions.length === 0 ? (
            <View className="py-2 items-center">
              <ActivityIndicator size="small" />
            </View>
          ) : (
            suggestions.map((s) => (
              <Pressable
                key={String(s.value)}
                onPress={() => {
                  onChange(String(s.value));
                  setAutocompleteFocused(false);
                }}
                className="px-2 py-1.5 rounded flex-row items-center justify-between"
              >
                <Text className="text-xs text-zinc-900 dark:text-zinc-100">{s.name}</Text>
                {String(s.value) !== s.name && (
                  <Text className="text-[10px] text-zinc-500">{String(s.value)}</Text>
                )}
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}
