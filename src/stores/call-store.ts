import { create } from 'zustand';
import { ApiError } from '@/lib/api-client';
import { resolveLivekitWsUrl } from '@/lib/server-config';
import { soundEffects } from '@/lib/sound-effects';
import { spacesApi } from '@/lib/spaces-api';
import { voiceApi, type CallMode } from '@/lib/voice-api';
import { useServerStore } from '@/stores/server-store';

export type MobileCallState =
  | { kind: 'idle' }
  | {
      kind: 'incoming';
      callId: string;
      callerId: string;
      roomName: string;
      mode: CallMode;
      isGroup: boolean;
      conversationId?: string;
      startedAt: string;
    }
  | {
      kind: 'outgoing';
      callId: string;
      calleeId: string;
      roomName: string;
      mode: CallMode;
      isGroup: boolean;
      conversationId?: string;
      startedAt: string;
    }
  | {
      kind: 'active';
      callId: string;
      roomName: string;
      livekitUrl: string;
      token: string;
      peerId?: string;
      mode: CallMode;
      isGroup: boolean;
      isCaller?: boolean;
      initialCameraEnabled?: boolean;
      conversationId?: string;
      startedAt: string;
    };

export interface ActiveSpaceVoice {
  spaceId: string;
  spaceName: string;
  channelId: string;
  channelName: string;
  roomName: string;
  livekitUrl: string;
  token: string;
  canPublish: boolean;
  canPublishVideo: boolean;
  videoLimitReached: boolean;
  serverMuted: boolean;
  serverDeafened: boolean;
  isAfkChannel: boolean;
  initialVideo: boolean;
  startedAt: string;
}

interface CallStoreState {
  callState: MobileCallState;
  activeVoice: ActiveSpaceVoice | null;
  minimized: boolean;
  busy: boolean;
  voiceMicMuted: boolean;
  voiceDeafened: boolean;
  voiceScreenSharing: boolean;
  voiceConnectionState: 'connecting' | 'connected' | 'reconnecting';
  reconnectNonce: number;
  setCallState: (next: MobileCallState) => void;
  setMinimized: (minimized: boolean) => void;
  setVoiceMicMuted: (muted: boolean) => void;
  setVoiceDeafened: (deafened: boolean) => void;
  setVoiceScreenSharing: (sharing: boolean) => void;
  setVoiceConnectionState: (state: 'connecting' | 'connected' | 'reconnecting') => void;
  updateActiveVoiceModeration: (patch: { serverMuted?: boolean; serverDeafened?: boolean }) => void;
  clearActiveVoiceLocal: () => void;
  resetCall: () => void;
  startDirectCall: (calleeId: string, mode?: CallMode) => Promise<void>;
  startGroupCall: (
    conversationId: string,
    mode?: CallMode,
    firstInviteeId?: string
  ) => Promise<void>;
  joinGroupCall: (callId: string, mode?: CallMode, conversationId?: string) => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  rejectIncomingCall: () => Promise<void>;
  hangUpCall: () => Promise<void>;
  upgradeCallToVideo: () => Promise<void>;
  reconnectActiveCall: () => Promise<'reconnected' | 'ended' | 'retry'>;
  joinSpaceVoice: (params: {
    spaceId: string;
    spaceName: string;
    channelId: string;
    channelName: string;
    initialVideo?: boolean;
  }) => Promise<void>;
  reconnectSpaceVoice: () => Promise<'reconnected' | 'ended' | 'retry'>;
  leaveSpaceVoice: () => Promise<void>;
}

function resolveLkUrl(backendUrl?: string | null): string {
  return resolveLivekitWsUrl(useServerStore.getState().config, backendUrl);
}

export const useCallStore = create<CallStoreState>((set, get) => ({
  callState: { kind: 'idle' },
  activeVoice: null,
  minimized: false,
  busy: false,
  voiceMicMuted: false,
  voiceDeafened: false,
  voiceScreenSharing: false,
  voiceConnectionState: 'connecting',
  reconnectNonce: 0,

  setCallState: (next) => set({ callState: next, minimized: false }),
  setMinimized: (minimized) => set({ minimized }),
  setVoiceMicMuted: (voiceMicMuted) => set({ voiceMicMuted }),
  setVoiceDeafened: (voiceDeafened) => set({ voiceDeafened }),
  setVoiceScreenSharing: (voiceScreenSharing) => set({ voiceScreenSharing }),
  setVoiceConnectionState: (voiceConnectionState) => set({ voiceConnectionState }),
  updateActiveVoiceModeration: (patch) => {
    const cur = get().activeVoice;
    if (!cur) return;
    const nextServerMuted = patch.serverMuted ?? cur.serverMuted;
    const nextServerDeafened = patch.serverDeafened ?? cur.serverDeafened;
    set({
      activeVoice: {
        ...cur,
        serverMuted: nextServerMuted,
        serverDeafened: nextServerDeafened,
      },
      ...(nextServerMuted ? { voiceMicMuted: true } : {}),
      ...(nextServerDeafened ? { voiceDeafened: true, voiceMicMuted: true } : {}),
    });
  },
  clearActiveVoiceLocal: () =>
    set({
      activeVoice: null,
      minimized: false,
      voiceMicMuted: false,
      voiceDeafened: false,
      voiceScreenSharing: false,
      voiceConnectionState: 'connecting',
    }),
  resetCall: () =>
    set({
      callState: { kind: 'idle' },
      minimized: false,
      busy: false,
      voiceMicMuted: false,
      voiceDeafened: false,
      voiceScreenSharing: false,
      voiceConnectionState: 'connecting',
    }),

  async startDirectCall(calleeId, mode = 'audio') {
    if (get().callState.kind !== 'idle' || get().busy) {
      throw new Error('Already in a call');
    }
    if (get().activeVoice) {
      await get().leaveSpaceVoice();
    }
    set({ busy: true });
    try {
      const { call } = await voiceApi.startCall(calleeId, mode);
      set({
        callState: {
          kind: 'outgoing',
          callId: call.id,
          calleeId,
          roomName: call.roomName,
          mode: call.mode || mode,
          isGroup: false,
          startedAt: call.startedAt,
        },
        minimized: false,
      });
    } finally {
      set({ busy: false });
    }
  },

  async startGroupCall(conversationId, mode = 'audio', firstInviteeId) {
    if (get().callState.kind !== 'idle' || get().busy) {
      throw new Error('Already in a call');
    }
    if (get().activeVoice) {
      await get().leaveSpaceVoice();
    }
    set({ busy: true });
    try {
      const existing = await voiceApi.getConversationCall(conversationId, 'active').catch(() => null);
      if (existing?.call?.id) {
        const joined = await voiceApi.joinGroupCall(existing.call.id);
        set({
          callState: {
            kind: 'active',
            callId: joined.call.id,
            roomName: joined.call.roomName,
            livekitUrl: resolveLkUrl(joined.livekitUrl),
            token: joined.token,
            mode: joined.call.mode || mode,
            isGroup: true,
            conversationId,
            startedAt: joined.call.startedAt,
          },
          minimized: false,
        });
        return;
      }

      const res = await voiceApi.startGroupCall(conversationId, firstInviteeId, mode);
      set({
        callState: {
          kind: 'active',
          callId: res.call.id,
          roomName: res.call.roomName,
          livekitUrl: resolveLkUrl(res.livekitUrl),
          token: res.token,
          mode: res.call.mode || mode,
          isGroup: true,
          conversationId,
          startedAt: res.call.startedAt,
        },
        minimized: false,
      });
    } finally {
      set({ busy: false });
    }
  },

  async joinGroupCall(callId, mode = 'audio', conversationId) {
    if (get().activeVoice) {
      await get().leaveSpaceVoice();
    }
    set({ busy: true });
    try {
      const joined = await voiceApi.joinGroupCall(callId);
      set({
        callState: {
          kind: 'active',
          callId: joined.call.id,
          roomName: joined.call.roomName,
          livekitUrl: resolveLkUrl(joined.livekitUrl),
          token: joined.token,
          mode: joined.call.mode || mode,
          isGroup: true,
          conversationId: joined.call.conversationId || conversationId,
          startedAt: joined.call.startedAt,
        },
        minimized: false,
      });
    } finally {
      set({ busy: false });
    }
  },

  async acceptIncomingCall() {
    const st = get().callState;
    if (st.kind !== 'incoming' || get().busy) return;
    if (get().activeVoice) {
      await get().leaveSpaceVoice();
    }
    // Optimistically transition to active connecting screen immediately for snappy UX
    set({
      busy: true,
      voiceConnectionState: 'connecting',
      minimized: false,
      callState: {
        kind: 'active',
        callId: st.callId,
        roomName: st.roomName,
        livekitUrl: '',
        token: '',
        peerId: st.callerId,
        mode: st.mode,
        isGroup: st.isGroup,
        isCaller: false,
        conversationId: st.conversationId,
        startedAt: st.startedAt,
      },
    });
    try {
      if (st.isGroup) {
        const joined = await voiceApi.joinGroupCall(st.callId);
        const cur = get().callState;
        if (cur.kind !== 'active' || cur.callId !== st.callId) return;
        set({
          callState: {
            kind: 'active',
            callId: joined.call.id,
            roomName: joined.call.roomName,
            livekitUrl: resolveLkUrl(joined.livekitUrl),
            token: joined.token,
            peerId: st.callerId,
            mode: joined.call.mode || st.mode,
            isGroup: true,
            conversationId: joined.call.conversationId || st.conversationId,
            startedAt: joined.call.startedAt,
          },
          minimized: false,
        });
      } else {
        const accepted = await voiceApi.acceptCall(st.callId);
        const cur = get().callState;
        if (cur.kind !== 'active' || cur.callId !== st.callId) return;
        set({
          callState: {
            kind: 'active',
            callId: accepted.call.id,
            roomName: accepted.call.roomName,
            livekitUrl: resolveLkUrl(accepted.livekitUrl),
            token: accepted.calleeToken,
            peerId: st.callerId,
            mode: accepted.call.mode || st.mode,
            isGroup: false,
            isCaller: false,
            startedAt: accepted.call.startedAt,
          },
          minimized: false,
        });
      }
    } catch (err) {
      const cur = get().callState;
      if (cur.kind === 'active' && cur.callId === st.callId && !cur.token) {
        set({ callState: { kind: 'idle' }, minimized: false });
      }
      throw err;
    } finally {
      set({ busy: false });
    }
  },

  async rejectIncomingCall() {
    const st = get().callState;
    if (st.kind !== 'incoming') return;
    set({ callState: { kind: 'idle' }, minimized: false });
    await voiceApi.rejectCall(st.callId, 'reject').catch(() => undefined);
  },

  async hangUpCall() {
    const st = get().callState;
    soundEffects.stopRingback();
    if (st.kind !== 'idle') {
      soundEffects.play('call_end');
    }
    set({
      callState: { kind: 'idle' },
      minimized: false,
      voiceMicMuted: false,
      voiceDeafened: false,
      voiceScreenSharing: false,
      voiceConnectionState: 'connecting',
    });
    if (st.kind === 'idle') return;
    if (st.kind === 'incoming') {
      await voiceApi.rejectCall(st.callId, 'reject').catch(() => undefined);
      return;
    }
    if (st.isGroup && st.kind === 'active') {
      await voiceApi.leaveGroupCall(st.callId).catch(() => undefined);
      return;
    }
    await voiceApi.endCall(st.callId).catch(() => undefined);
  },

  async upgradeCallToVideo() {
    const st = get().callState;
    if (st.kind !== 'active' || st.mode === 'video') return;
    const res = await voiceApi.updateCallMode(st.callId, 'video');
    set({
      callState: {
        ...st,
        mode: 'video',
        initialCameraEnabled: false,
        token: res.token || st.token,
        livekitUrl: resolveLkUrl(res.livekitUrl || st.livekitUrl),
      },
    });
  },

  async reconnectActiveCall() {
    const st = get().callState;
    if (st.kind !== 'active') return 'ended';
    set({ voiceConnectionState: 'reconnecting' });
    try {
      let nextToken = st.token;
      let nextUrl = st.livekitUrl;
      if (st.isGroup) {
        const joined = await voiceApi.joinGroupCall(st.callId);
        nextToken = joined.token;
        nextUrl = resolveLkUrl(joined.livekitUrl);
      } else {
        const refreshed = await voiceApi.refreshTokens(st.callId);
        nextToken = refreshed.token;
        nextUrl = resolveLkUrl(refreshed.livekitUrl);
      }
      if (!nextToken) {
        return 'retry';
      }
      const latest = get().callState;
      if (latest.kind !== 'active' || latest.callId !== st.callId) {
        return 'ended';
      }
      set((prev) => ({
        callState: {
          ...latest,
          token: nextToken,
          livekitUrl: nextUrl,
        },
        reconnectNonce: prev.reconnectNonce + 1,
      }));
      return 'reconnected';
    } catch (err) {
      if (err instanceof ApiError && (err.status === 400 || err.status === 403 || err.status === 404 || err.status === 409)) {
        return 'ended';
      }
      return 'retry';
    }
  },

  async joinSpaceVoice({ spaceId, spaceName, channelId, channelName, initialVideo = false }) {
    const currentVoice = get().activeVoice;
    if (currentVoice && currentVoice.channelId === channelId) {
      set({ minimized: false });
      return;
    }
    if (get().callState.kind !== 'idle') {
      await get().hangUpCall();
    }
    if (currentVoice) {
      await spacesApi
        .leaveVoiceChannel(currentVoice.spaceId, currentVoice.channelId)
        .catch(() => undefined);
    }
    set({ busy: true, voiceConnectionState: 'connecting' });
    try {
      const joined = await spacesApi.joinVoiceChannel(spaceId, channelId);
      const serverMuted = Boolean(joined.serverMuted);
      const serverDeafened = Boolean(joined.serverDeafened);
      const isAfkChannel = Boolean(joined.isAfkChannel);
      const canPublish = joined.canPublish !== false && !serverMuted && !isAfkChannel;
      set((prev) => ({
        activeVoice: {
          spaceId,
          spaceName,
          channelId,
          channelName,
          roomName: joined.roomName,
          livekitUrl: resolveLkUrl(joined.livekitUrl),
          token: joined.token,
          canPublish,
          canPublishVideo: joined.canPublishVideo !== false && !isAfkChannel,
          videoLimitReached: Boolean(joined.videoLimitReached),
          serverMuted,
          serverDeafened,
          isAfkChannel,
          initialVideo,
          startedAt: new Date().toISOString(),
        },
        minimized: false,
        voiceMicMuted: !canPublish,
        voiceDeafened: serverDeafened,
        voiceScreenSharing: false,
        voiceConnectionState: 'connecting',
        reconnectNonce: prev.reconnectNonce + 1,
      }));
    } finally {
      set({ busy: false });
    }
  },

  async reconnectSpaceVoice() {
    const cur = get().activeVoice;
    if (!cur) return 'ended';
    set({ voiceConnectionState: 'reconnecting' });
    try {
      const joined = await spacesApi.joinVoiceChannel(cur.spaceId, cur.channelId);
      const latest = get().activeVoice;
      if (!latest || latest.channelId !== cur.channelId) {
        return 'ended';
      }
      const serverMuted = Boolean(joined.serverMuted);
      const serverDeafened = Boolean(joined.serverDeafened);
      const isAfkChannel = Boolean(joined.isAfkChannel);
      const canPublish = joined.canPublish !== false && !serverMuted && !isAfkChannel;
      set((prev) => ({
        activeVoice: {
          ...latest,
          roomName: joined.roomName,
          livekitUrl: resolveLkUrl(joined.livekitUrl),
          token: joined.token,
          canPublish,
          canPublishVideo: joined.canPublishVideo !== false && !isAfkChannel,
          videoLimitReached: Boolean(joined.videoLimitReached),
          serverMuted,
          serverDeafened,
          isAfkChannel,
        },
        voiceMicMuted: prev.voiceMicMuted || !canPublish,
        voiceDeafened: prev.voiceDeafened || serverDeafened,
        reconnectNonce: prev.reconnectNonce + 1,
      }));
      return 'reconnected';
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        return 'ended';
      }
      return 'retry';
    }
  },

  async leaveSpaceVoice() {
    const currentVoice = get().activeVoice;
    if (currentVoice) {
      soundEffects.play('vc_leave');
    }
    set({
      activeVoice: null,
      minimized: false,
      voiceMicMuted: false,
      voiceDeafened: false,
      voiceScreenSharing: false,
      voiceConnectionState: 'connecting',
    });
    if (currentVoice) {
      await spacesApi
        .leaveVoiceChannel(currentVoice.spaceId, currentVoice.channelId)
        .catch(() => undefined);
    }
  },
}));
