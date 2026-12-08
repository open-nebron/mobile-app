import { apiRequest } from './api-client';

export interface BotEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface BotEmbed {
  title?: string;
  description?: string;
  url?: string;
  color?: string | number;
  fields?: BotEmbedField[];
  image?: { url: string } | string;
  footer?: { text: string; iconUrl?: string } | string;
}

export interface BotButtonComponent {
  type: 2 | 'button';
  customId?: string;
  custom_id?: string;
  label: string;
  style?: 'Primary' | 'Secondary' | 'Danger' | 'Link' | 'primary' | 'secondary' | 'danger' | 'link' | 1 | 2 | 4 | 5;
  url?: string;
  disabled?: boolean;
}

export interface BotSelectOption {
  label: string;
  value: string;
  description?: string;
}

export interface BotSelectComponent {
  type: 3 | 'select';
  customId?: string;
  custom_id?: string;
  placeholder?: string;
  options: BotSelectOption[];
  disabled?: boolean;
}

export type BotComponentItem = BotButtonComponent | BotSelectComponent;

export interface BotActionRow {
  type?: 1 | 'action_row';
  components: BotComponentItem[];
}

export interface BotCommandOptionItem {
  name: string;
  description: string;
  type: 'string' | 'integer' | 'boolean' | 'user' | 'channel';
  required?: boolean;
}

export interface BotCommandItem {
  id: string;
  botId: string;
  botName: string;
  botAvatarUrl: string | null;
  name: string;
  description: string;
  options: BotCommandOptionItem[];
}

export interface BotModalFieldPrompt {
  customId: string;
  label: string;
  style?: 'short' | 'paragraph';
  placeholder?: string;
  required?: boolean;
  value?: string;
  minLength?: number;
  maxLength?: number;
}

export interface BotModalPrompt {
  targetUserId?: string;
  interactionId: string;
  botId: string;
  botName?: string;
  conversationId: string;
  customId: string;
  title: string;
  fields: BotModalFieldPrompt[];
}

export interface ParsedBotPayload {
  isBotPayload: boolean;
  text: string;
  embeds: BotEmbed[];
  components: BotActionRow[];
  botName?: string | null;
  interactionId?: string | null;
}

export function parseBotMessagePayload(message: {
  body?: string | null;
  kind?: string | null;
  isBot?: boolean;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  interactionId?: string | null;
  botName?: string | null;
}): ParsedBotPayload {
  let text = message.body ?? '';
  let embeds: BotEmbed[] = Array.isArray(message.embeds)
    ? (message.embeds as unknown as BotEmbed[])
    : [];
  let components: BotActionRow[] = Array.isArray(message.components)
    ? (message.components as unknown as BotActionRow[])
    : [];
  let botName = message.botName ?? null;
  let interactionId = message.interactionId ?? null;
  let isBotPayload = Boolean(
    message.isBot ||
      message.kind === 'bot' ||
      embeds.length > 0 ||
      components.length > 0
  );

  if (typeof message.body === 'string' && message.body.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(message.body);
      if (parsed && typeof parsed === 'object' && parsed.type === 'bot_message') {
        isBotPayload = true;
        text = typeof parsed.text === 'string' ? parsed.text : '';
        if (embeds.length === 0 && Array.isArray(parsed.embeds)) {
          embeds = parsed.embeds as BotEmbed[];
        }
        if (components.length === 0 && Array.isArray(parsed.components)) {
          components = parsed.components as BotActionRow[];
        }
        if (!botName && typeof parsed.botName === 'string') {
          botName = parsed.botName;
        }
        if (!interactionId && typeof parsed.interactionId === 'string') {
          interactionId = parsed.interactionId;
        }
      }
    } catch {
      // treat as normal plaintext
    }
  }

  return {
    isBotPayload,
    text,
    embeds,
    components,
    botName,
    interactionId,
  };
}

export function normalizeEmbedColor(color?: string | number): string {
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  if (typeof color === 'string' && /^#?[0-9a-f]{3,8}$/i.test(color.trim())) {
    const clean = color.trim();
    return clean.startsWith('#') ? clean : `#${clean}`;
  }
  return '#5865f2';
}

export async function listChannelCommands(conversationId: string): Promise<BotCommandItem[]> {
  try {
    const res = await apiRequest<{ commands?: BotCommandItem[] }>(
      'bots',
      `/channels/${encodeURIComponent(conversationId)}/commands`
    );
    return res?.commands ?? [];
  } catch {
    return [];
  }
}

export async function sendBotInteraction(payload: {
  type: 'button' | 'select' | 'command' | 'modal_submit';
  botId: string;
  conversationId: string;
  messageId?: string;
  customId?: string;
  values?: string[];
  commandName?: string;
  options?: Record<string, unknown>;
  fields?: Record<string, unknown>;
  parentInteractionId?: string;
}): Promise<{ interactionId: string; token: string; dispatched: boolean }> {
  return apiRequest<{ interactionId: string; token: string; dispatched: boolean }>(
    'bots',
    '/bot-gateway/interactions',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}
