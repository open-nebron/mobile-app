import type { ConnectedSocialAccount, SocialConnectionProvider } from '@/types';
import { apiRequest } from './api-client';

export const ZENUXS_CONNECT_BASE_URL = 'https://api.auth.zenuxs.in';

export const SOCIAL_PROVIDER_META: Record<
  SocialConnectionProvider,
  { label: string; description: string; accent: string; countLabel: string }
> = {
  youtube: {
    label: 'YouTube',
    description: 'Display your channel handle & subscriber count.',
    accent: '#ef4444',
    countLabel: 'subscribers',
  },
  github: {
    label: 'GitHub',
    description: 'Showcase your GitHub username & followers.',
    accent: '#a1a1aa',
    countLabel: 'followers',
  },
  x: {
    label: 'X',
    description: 'Link your X (Twitter) handle & followers.',
    accent: '#38bdf8',
    countLabel: 'followers',
  },
  linkedin: {
    label: 'LinkedIn',
    description: 'Verify your LinkedIn identity & connections.',
    accent: '#0a66c2',
    countLabel: 'connections',
  },
  facebook: {
    label: 'Facebook',
    description: 'Connect your Facebook profile badge.',
    accent: '#1877f2',
    countLabel: 'followers',
  },
};

export function formatSocialCount(count: number | null | undefined): string | null {
  if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) return null;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(count));
}

export function buildZenuxsConnectUrl(
  provider: SocialConnectionProvider,
  redirectTo = 'nebron://settings/connections'
): string {
  return `${ZENUXS_CONNECT_BASE_URL}/chatapp/connect/${provider}?redirect_to=${encodeURIComponent(redirectTo)}`;
}

export const connectionsApi = {
  async listMine(): Promise<ConnectedSocialAccount[]> {
    const res = await apiRequest<{ connections: ConnectedSocialAccount[] }>('core', '/me/connections');
    return res.connections ?? [];
  },

  async verifyProof(proof: string): Promise<{
    connection: ConnectedSocialAccount;
    connections: ConnectedSocialAccount[];
  }> {
    return apiRequest('core', '/me/connections/verify', {
      method: 'POST',
      body: JSON.stringify({ proof }),
    });
  },

  async disconnect(provider: SocialConnectionProvider): Promise<{
    ok: boolean;
    connections: ConnectedSocialAccount[];
  }> {
    return apiRequest('core', `/me/connections/${provider}`, {
      method: 'DELETE',
    });
  },
};
