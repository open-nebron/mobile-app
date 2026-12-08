import { create } from 'zustand';
import { resolveLivekitWsUrl } from '@/lib/server-config';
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
  initialVideo: boolean;
  startedAt: string;
}

interface CallStoreState {
  callState: MobileCallState;
  activeVoice: ActiveSpaceVoice | null;
  minimized: boolean;
  busy: boolean;
  setCallState: (next: MobileCallState) => void;
  setMinimized: (minimized: boolean) => void;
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
  joinSpaceVoice: (params: {
    spaceId: string;
    spaceName: string;
    channelId: string;
    channelName: string;
    initialVideo?: boolean;
  }) => Promise<void>;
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

  setCallState: (next) => set({ callState: next, minimized: false }),
  setMinimized: (minimized) => set({ minimized }),
  resetCall: () => set({ callState: { kind: 'idle' }, minimized: false, busy: false }),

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
    set({ busy: true });
    try {
      if (st.isGroup) {
        const joined = await voiceApi.joinGroupCall(st.callId);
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
            startedAt: accepted.call.startedAt,
          },
          minimized: false,
        });
      }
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
    set({ callState: { kind: 'idle' }, minimized: false });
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
        token: res.token || st.token,
        livekitUrl: resolveLkUrl(res.livekitUrl || st.livekitUrl),
      },
    });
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
    set({ busy: true });
    try {
      const joined = await spacesApi.joinVoiceChannel(spaceId, channelId);
      set({
        activeVoice: {
          spaceId,
          spaceName,
          channelId,
          channelName,
          roomName: joined.roomName,
          livekitUrl: resolveLkUrl(joined.livekitUrl),
          token: joined.token,
          canPublish: joined.canPublish !== false,
          initialVideo,
          startedAt: new Date().toISOString(),
        },
        minimized: false,
      });
    } finally {
      set({ busy: false });
    }
  },

  async leaveSpaceVoice() {
    const currentVoice = get().activeVoice;
    set({ activeVoice: null, minimized: false });
    if (currentVoice) {
      await spacesApi
        .leaveVoiceChannel(currentVoice.spaceId, currentVoice.channelId)
        .catch(() => undefined);
    }
  },
}));
