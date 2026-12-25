import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type SoundEffectId =
  | 'call_connect'
  | 'call_end'
  | 'vc_join'
  | 'vc_leave'
  | 'screen_share_on'
  | 'screen_share_off'
  | 'mute'
  | 'unmute'
  | 'message_receive';

const SOUND_SOURCES: Record<SoundEffectId | 'call_ringback', number> = {
  call_connect: require('../../assets/sounds/call_connect.wav'),
  call_end: require('../../assets/sounds/call_end.wav'),
  call_ringback: require('../../assets/sounds/call_ringback.wav'),
  vc_join: require('../../assets/sounds/vc_join.wav'),
  vc_leave: require('../../assets/sounds/vc_leave.wav'),
  screen_share_on: require('../../assets/sounds/screen_share_on.wav'),
  screen_share_off: require('../../assets/sounds/screen_share_off.wav'),
  mute: require('../../assets/sounds/mute.wav'),
  unmute: require('../../assets/sounds/unmute.wav'),
  message_receive: require('../../assets/sounds/message_receive.wav'),
};

class MobileSoundEffects {
  private lastPlayed = new Map<SoundEffectId, number>();
  private players = new Map<SoundEffectId, AudioPlayer>();
  private ringbackTimer: ReturnType<typeof setInterval> | null = null;
  private ringbackPlayer: AudioPlayer | null = null;
  private audioModeReady = false;
  private inCall = false;

  setInCall(active: boolean): void {
    this.inCall = active;
  }

  private ensureAudioMode(): void {
    // Do NOT override LiveKit's communication audio session during active calls/VCs
    if (this.inCall || this.audioModeReady) return;
    this.audioModeReady = true;
    void setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    }).catch(() => {
      this.audioModeReady = false;
    });
  }

  play(id: SoundEffectId, minIntervalMs = 100): void {
    const now = Date.now();
    const prev = this.lastPlayed.get(id) ?? 0;
    if (now - prev < minIntervalMs) return;
    this.lastPlayed.set(id, now);

    this.ensureAudioMode();
    try {
      let player = this.players.get(id);
      if (!player) {
        player = createAudioPlayer(SOUND_SOURCES[id]);
        this.players.set(id, player);
      }
      player.volume = 1.0;
      void player.seekTo(0).catch(() => undefined);
      player.play();
    } catch {
      // Never crash if audio hardware / session is busy
    }
  }

  startRingback(): void {
    if (this.ringbackTimer) return;
    this.ensureAudioMode();
    const playBurst = () => {
      try {
        if (!this.ringbackPlayer) {
          this.ringbackPlayer = createAudioPlayer(SOUND_SOURCES.call_ringback);
        }
        this.ringbackPlayer.volume = 1.0;
        void this.ringbackPlayer.seekTo(0).catch(() => undefined);
        this.ringbackPlayer.play();
      } catch {
        // Ignore
      }
    };
    playBurst();
    this.ringbackTimer = setInterval(playBurst, 2800);
  }

  stopRingback(): void {
    if (this.ringbackTimer) {
      clearInterval(this.ringbackTimer);
      this.ringbackTimer = null;
    }
    try {
      this.ringbackPlayer?.pause();
    } catch {
      // Ignore
    }
  }
}

export const soundEffects = new MobileSoundEffects();
