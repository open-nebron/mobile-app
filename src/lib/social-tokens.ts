export type TextSegment =
  | { type: 'text'; text: string }
  | { type: 'mention'; text: string; username: string }
  | { type: 'hashtag'; text: string; tag: string };

const TOKEN_PATTERN =
  /(?<![a-zA-Z0-9_.@])@[a-zA-Z][a-zA-Z0-9_.]{1,29}|(?<![a-zA-Z0-9_])#[a-zA-Z0-9_]{1,50}/g;

export function tokenizeSocialText(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  const regex = new RegExp(TOKEN_PATTERN.source, 'g');
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const start = match.index;

    if (raw.startsWith('@')) {
      const cleaned = raw.slice(1).replace(/\.+$/, '');
      if (cleaned.length < 2) {
        continue;
      }
      if (start > lastIndex) {
        segments.push({ type: 'text', text: text.slice(lastIndex, start) });
      }
      const tokenText = `@${cleaned}`;
      segments.push({
        type: 'mention',
        text: tokenText,
        username: cleaned.toLowerCase(),
      });
      const consumedEnd = start + tokenText.length;
      lastIndex = consumedEnd;
      regex.lastIndex = consumedEnd;
      continue;
    }

    if (raw.startsWith('#')) {
      const cleaned = raw.slice(1);
      if (cleaned.length < 1) continue;
      if (start > lastIndex) {
        segments.push({ type: 'text', text: text.slice(lastIndex, start) });
      }
      segments.push({
        type: 'hashtag',
        text: raw,
        tag: cleaned.toLowerCase(),
      });
      lastIndex = start + raw.length;
    }
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) });
  }

  return segments;
}
