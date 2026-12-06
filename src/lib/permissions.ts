export const PermissionBits = {
  VIEW_CHANNELS: 1n << 0n,
  VIEW_CHANNEL: 1n << 0n,
  MANAGE_CHANNELS: 1n << 1n,
  MANAGE_ROLES: 1n << 2n,
  MANAGE_SPACE: 1n << 3n,
  KICK_MEMBERS: 1n << 4n,
  BAN_MEMBERS: 1n << 5n,
  CREATE_INVITES: 1n << 6n,
  ADMINISTRATOR: 1n << 7n,
  SEND_MESSAGES: 1n << 8n,
  MANAGE_MESSAGES: 1n << 9n,
  EMBED_LINKS: 1n << 10n,
  ATTACH_FILES: 1n << 11n,
  READ_HISTORY: 1n << 12n,
  MENTION_EVERYONE: 1n << 13n,
  ADD_REACTIONS: 1n << 14n,
  CONNECT: 1n << 15n,
  SPEAK: 1n << 16n,
  VIDEO: 1n << 17n,
  MUTE_MEMBERS: 1n << 18n,
  DEAFEN_MEMBERS: 1n << 19n,
  MANAGE_NICKNAMES: 1n << 20n,
} as const;

export function parsePermissions(value: string | number | bigint | null | undefined): bigint {
  if (value === null || value === undefined || value === '') return 0n;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? BigInt(Math.trunc(value)) : 0n;
  }
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? BigInt(trimmed) : 0n;
}

export function hasPermission(perms: bigint, bit: bigint): boolean {
  if ((perms & PermissionBits.ADMINISTRATOR) !== 0n) return true;
  return (perms & bit) === bit;
}

export const canManageChannels = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_CHANNELS);
export const canManageRoles = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_ROLES);
export const canManageSpace = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_SPACE);
export const canCreateInvites = (p: bigint) => hasPermission(p, PermissionBits.CREATE_INVITES);
export const canManageMessages = (p: bigint) => hasPermission(p, PermissionBits.MANAGE_MESSAGES);
export const canKickMembers = (p: bigint) => hasPermission(p, PermissionBits.KICK_MEMBERS);
export const canBanMembers = (p: bigint) => hasPermission(p, PermissionBits.BAN_MEMBERS);
