import * as React from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import faMeta from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/FontAwesome6Free_meta.json';
import { Hash, Megaphone, MessageSquareText, RotateCcw, Search, Volume2 } from 'lucide-react-native';
import type { SpaceChannelKind } from '@/types';

export const CHANNEL_ICON_COLORS = [
  '#a1a1aa',
  '#f4f4f5',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#ef4444',
  '#f97316',
  '#f59e0b',
  '#eab308',
  '#22c55e',
  '#10b981',
  '#14b8a6',
  '#06b6d4',
  '#3b82f6',
] as const;

export type IconStyleFilter = 'all' | 'solid' | 'outline' | 'brands';

export interface MobileChannelIconEntry {
  key: string; // e.g. "fas:fire", "far:star", "fab:github"
  name: string;
  style: 'solid' | 'outline' | 'brands';
}

let cachedIcons: MobileChannelIconEntry[] | null = null;

function getAllIcons(): MobileChannelIconEntry[] {
  if (cachedIcons) return cachedIcons;
  const meta = faMeta as {
    solid?: string[];
    regular?: string[];
    brands?: string[];
  };
  const out: MobileChannelIconEntry[] = [];
  for (const name of meta.solid || []) {
    out.push({ key: `fas:${name}`, name, style: 'solid' });
  }
  for (const name of meta.regular || []) {
    out.push({ key: `far:${name}`, name, style: 'outline' });
  }
  for (const name of meta.brands || []) {
    out.push({ key: `fab:${name}`, name, style: 'brands' });
  }
  cachedIcons = out;
  return out;
}

export function ChannelIcon({
  icon,
  iconColor,
  kind,
  size = 16,
  color,
  isVoiceActive,
}: {
  icon?: string | null;
  iconColor?: string | null;
  kind: SpaceChannelKind;
  size?: number;
  color?: string;
  isVoiceActive?: boolean;
}) {
  const resolvedColor =
    iconColor ||
    color ||
    (kind === 'announcement'
      ? '#f59e0b'
      : kind === 'forum'
        ? '#38bdf8'
        : kind === 'voice' && isVoiceActive
          ? '#10b981'
          : '#a1a1aa');

  if (icon) {
    const colonIdx = icon.indexOf(':');
    const prefix = colonIdx > 0 ? icon.slice(0, colonIdx) : 'fas';
    const name = colonIdx > 0 ? icon.slice(colonIdx + 1) : icon;
    if (name) {
      return (
        <FontAwesome6
          name={name as never}
          size={size}
          color={resolvedColor}
          solid={prefix === 'fas'}
          brand={prefix === 'fab'}
          iconStyle={prefix === 'fab' ? 'brand' : prefix === 'far' ? 'regular' : 'solid'}
        />
      );
    }
  }

  if (kind === 'announcement') {
    return <Megaphone size={size} color={resolvedColor} />;
  }
  if (kind === 'forum') {
    return <MessageSquareText size={size} color={resolvedColor} />;
  }
  if (kind === 'voice') {
    return <Volume2 size={size} color={resolvedColor} />;
  }
  return <Hash size={size} color={resolvedColor} />;
}

export function ChannelIconPicker({
  icon,
  iconColor,
  kind,
  onChange,
}: {
  icon: string | null;
  iconColor: string | null;
  kind: SpaceChannelKind;
  onChange: (next: { icon: string | null; iconColor: string | null }) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [styleFilter, setStyleFilter] = React.useState<IconStyleFilter>('all');
  const [limit, setLimit] = React.useState(72);

  const all = React.useMemo(() => getAllIcons(), []);
  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase().replace(/\s+/g, '-');
    return all.filter((entry) => {
      if (styleFilter !== 'all' && entry.style !== styleFilter) return false;
      if (q && !entry.name.includes(q)) return false;
      return true;
    });
  }, [all, search, styleFilter]);

  const visible = React.useMemo(() => filtered.slice(0, limit), [filtered, limit]);

  return (
    <View className="gap-2.5 mb-3">
      <View className="flex-row items-center gap-3">
        <Pressable
          onPress={() => setOpen((v) => !v)}
          className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 items-center justify-center active:opacity-80"
        >
          <ChannelIcon icon={icon} iconColor={iconColor} kind={kind} size={18} />
        </Pressable>

        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-2">
            <Pressable onPress={() => setOpen((v) => !v)}>
              <Text className="text-xs font-semibold text-indigo-400">
                {open ? 'Hide icon library' : icon ? 'Change icon & color' : 'Customize icon & color'}
              </Text>
            </Pressable>
            {(icon || iconColor) ? (
              <Pressable
                onPress={() => onChange({ icon: null, iconColor: null })}
                className="flex-row items-center gap-1"
              >
                <RotateCcw size={11} color="#71717a" />
                <Text className="text-[11px] text-zinc-500">Reset</Text>
              </Pressable>
            ) : null}
          </View>
          <Text className="text-[11px] text-zinc-500 mt-0.5" numberOfLines={1}>
            {icon ? icon.split(':')[1] : 'Default channel symbol'}
            {iconColor ? ` · ${iconColor}` : ''}
          </Text>
        </View>
      </View>

      {open ? (
        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/90 p-3 gap-2.5">
          {/* Search */}
          <View className="flex-row items-center gap-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5">
            <Search size={14} color="#71717a" />
            <TextInput
              value={search}
              onChangeText={(v) => {
                setSearch(v);
                setLimit(72);
              }}
              placeholder="Search icons (fire, game, music, star)..."
              placeholderTextColor="#71717a"
              autoCapitalize="none"
              className="flex-1 text-xs text-zinc-900 dark:text-zinc-100 py-0.5"
            />
          </View>

          {/* Style pills */}
          <View className="flex-row items-center gap-1.5">
            {(['all', 'solid', 'outline', 'brands'] as IconStyleFilter[]).map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  setStyleFilter(s);
                  setLimit(72);
                }}
                className={`px-2.5 py-1 rounded-full ${
                  styleFilter === s ? 'bg-indigo-600' : 'bg-zinc-200 dark:bg-zinc-800'
                }`}
              >
                <Text
                  className={`text-[11px] font-medium capitalize ${
                    styleFilter === s ? 'text-white' : 'text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {s}
                </Text>
              </Pressable>
            ))}
            <Text className="ml-auto text-[10px] text-zinc-500">{filtered.length}</Text>
          </View>

          {/* Color swatches */}
          <View className="flex-row flex-wrap items-center gap-2">
            {CHANNEL_ICON_COLORS.map((hex) => {
              const selected = (iconColor || '').toLowerCase() === hex.toLowerCase();
              return (
                <Pressable
                  key={hex}
                  onPress={() => onChange({ icon, iconColor: hex })}
                  style={{
                    backgroundColor: hex,
                    borderWidth: selected ? 2 : 0,
                    borderColor: '#ffffff',
                  }}
                  className="w-6 h-6 rounded-full"
                />
              );
            })}
          </View>

          {/* Icon grid */}
          <FlatList
            data={visible}
            keyExtractor={(item) => item.key}
            numColumns={7}
            scrollEnabled={true}
            nestedScrollEnabled={true}
            style={{ maxHeight: 200 }}
            renderItem={({ item }) => {
              const active = icon === item.key;
              return (
                <Pressable
                  onPress={() => onChange({ icon: item.key, iconColor })}
                  style={{ flex: 1 / 7 }}
                  className={`h-10 items-center justify-center rounded-lg ${
                    active ? 'bg-indigo-500/25 border border-indigo-500' : ''
                  }`}
                >
                  <FontAwesome6
                    name={item.name as never}
                    size={16}
                    color={iconColor || (active ? '#818cf8' : '#e4e4e7')}
                    solid={item.style === 'solid'}
                    brand={item.style === 'brands'}
                    iconStyle={item.style === 'brands' ? 'brand' : item.style === 'outline' ? 'regular' : 'solid'}
                  />
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text className="py-6 text-center text-xs text-zinc-500">
                No icons match &ldquo;{search}&rdquo;.
              </Text>
            }
          />

          {filtered.length > visible.length ? (
            <Pressable
              onPress={() => setLimit((prev) => prev + 84)}
              className="w-full py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 items-center"
            >
              <Text className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
                Show more ({filtered.length - visible.length} remaining)
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
