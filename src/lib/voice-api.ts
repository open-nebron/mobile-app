import { apiRequest } from './api-client';

export type CallMode = 'audio' | 'video';

export interface CallRecord {
  id: string;
  callerId: string;
  calleeId: string;
  roomName: string;
  state: 'ringing' | 'accepted' | 'rejected' | 'ended' | 'missed' | 'timed_out' | 'cancelled';
  startedAt: string;
  acceptedAt?: string | null;
  endedAt?: string | null;
  durationSeconds?: number | null;
  endedBy?: string | null;
  endReason?: string | null;
  mode?: CallMode;
  conversationId?: string | null;
  hostId?: string | null;
  participants?: string[];
}

type RawCallRecord = Partial<CallRecord> & { createdAt?: string };

export function normalizeCallRecord(raw: RawCallRecord): CallRecord {
  return {
    ...(raw as CallRecord),
    startedAt: raw.startedAt || raw.createdAt || new Date().toISOString(),
  };
}

export function computeCallDurationSeconds(call: CallRecord): number {
  if (call.endedAt && call.acceptedAt) {
    const start = new Date(call.acceptedAt).getTime();
    const end = new Date(call.endedAt).getTime();
    if (Number.isFinite(start) && Number.isFinite(end)) {
      return Math.max(0, Math.round((end - start) / 1000));
    }
  }
  return Math.max(0, call.durationSeconds ?? 0);
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  if (safe === 0) return '0s';
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export const voiceApi = {
  async startCall(calleeId: string, mode: CallMode = 'audio'): Promise<{ call: CallRecord }> {
    const res = await apiRequest<{ call?: RawCallRecord } & RawCallRecord>('voice', '/calls', {
      method: 'POST',
      body: JSON.stringify({ calleeId, mode }),
    });
    const rawCall = res?.call ?? res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async endCall(callId: string): Promise<{ call: CallRecord }> {
    const res = await apiRequest<{ call?: RawCallRecord } & RawCallRecord>(
      'voice',
      `/calls/${encodeURIComponent(callId)}/end`,
      { method: 'POST' }
    );
    const rawCall = res?.call ?? res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async getActiveCall(): Promise<{ call: CallRecord } | null> {
    const res = await apiRequest<({ call?: RawCallRecord } & RawCallRecord) | null>(
      'voice',
      '/calls/active'
    );
    if (!res) return null;
    const rawCall = res?.call ?? res;
    return rawCall?.id ? { call: normalizeCallRecord(rawCall) } : null;
  },

  async getCallHistory(params: {
    before?: string;
    limit?: number;
  } = {}): Promise<{ data: CallRecord[]; hasMore: boolean }> {
    const query = new URLSearchParams();
    if (params.before) query.set('before', params.before);
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    const res = await apiRequest<{
      calls?: RawCallRecord[];
      data?: RawCallRecord[];
      nextCursor?: string;
    }>('voice', `/calls${qs ? `?${qs}` : ''}`);
    const list = (res?.calls || res?.data || []).map(normalizeCallRecord);
    return {
      data: list,
      hasMore: Boolean(res?.nextCursor),
    };
  },
};
