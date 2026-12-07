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

  async acceptCall(callId: string): Promise<{
    call: CallRecord;
    callerToken: string;
    calleeToken: string;
    livekitUrl: string;
  }> {
    const res = await apiRequest<{
      call: RawCallRecord;
      callerToken: string;
      calleeToken: string;
      livekitUrl: string;
    }>('voice', `/calls/${encodeURIComponent(callId)}/accept`, {
      method: 'POST',
    });
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },

  async rejectCall(callId: string, reason = 'reject'): Promise<{ call: CallRecord }> {
    const res = await apiRequest<{ call?: RawCallRecord } & RawCallRecord>(
      'voice',
      `/calls/${encodeURIComponent(callId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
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

  async startGroupCall(
    conversationId: string,
    firstInviteeId?: string,
    mode: CallMode = 'audio'
  ): Promise<{ call: CallRecord; token: string; livekitUrl: string }> {
    const res = await apiRequest<{ call: RawCallRecord; token: string; livekitUrl: string }>(
      'voice',
      `/conversations/${encodeURIComponent(conversationId)}/calls`,
      {
        method: 'POST',
        body: JSON.stringify({ firstInviteeId, mode }),
      }
    );
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },

  async joinGroupCall(
    callId: string
  ): Promise<{ call: CallRecord; token: string; livekitUrl: string }> {
    const res = await apiRequest<{ call: RawCallRecord; token: string; livekitUrl: string }>(
      'voice',
      `/calls/${encodeURIComponent(callId)}/join`,
      { method: 'POST' }
    );
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
  },

  async leaveGroupCall(callId: string): Promise<{ ok: boolean; remainingCount: number }> {
    return apiRequest<{ ok: boolean; remainingCount: number }>(
      'voice',
      `/calls/${encodeURIComponent(callId)}/leave`,
      { method: 'POST' }
    );
  },

  async endGroupCall(callId: string): Promise<{ call: CallRecord }> {
    const res = await apiRequest<{ call?: RawCallRecord } & RawCallRecord>(
      'voice',
      `/calls/${encodeURIComponent(callId)}`,
      { method: 'DELETE' }
    );
    const rawCall = res?.call ?? res;
    return { call: normalizeCallRecord(rawCall) };
  },

  async getConversationCall(
    conversationId: string,
    state?: string
  ): Promise<{ call: CallRecord } | null> {
    const query = new URLSearchParams();
    query.set('conversationId', conversationId);
    if (state) query.set('state', state);
    const res = await apiRequest<({ call?: RawCallRecord } & RawCallRecord) | null>(
      'voice',
      `/calls?${query.toString()}`
    );
    if (!res) return null;
    const rawCall = res?.call ?? res;
    return rawCall?.id ? { call: normalizeCallRecord(rawCall) } : null;
  },

  async refreshTokens(callId: string): Promise<{
    callerToken: string;
    calleeToken: string;
    livekitUrl: string;
  }> {
    return apiRequest('voice', `/calls/${encodeURIComponent(callId)}/tokens`, {
      method: 'POST',
    });
  },

  async updateCallMode(
    callId: string,
    mode: CallMode
  ): Promise<{ callerToken: string; calleeToken: string; livekitUrl: string; call: CallRecord }> {
    const res = await apiRequest<{
      callerToken: string;
      calleeToken: string;
      livekitUrl: string;
      call: RawCallRecord;
    }>('voice', `/calls/${encodeURIComponent(callId)}/mode`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    });
    return {
      ...res,
      call: normalizeCallRecord(res.call),
    };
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
