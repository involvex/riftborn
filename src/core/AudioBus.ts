import type Phaser from 'phaser';
import {
  musicFallbackFreqs,
  planMusicLoad,
  resolveMusicPlayback,
} from './MusicPlayback';
import { settingsStore } from './SettingsStore';

/** Keys loaded in BootScene (`public/assets/audio/…`). */
export const SFX_KEYS = {
  uiClick: 'sfx-ui-click',
  hit: 'sfx-hit',
  skill: 'sfx-skill',
  levelUp: 'sfx-level-up',
  death: 'sfx-death',
  loot: 'sfx-loot',
  lootMagic: 'sfx-loot-magic',
  lootRare: 'sfx-loot-rare',
  lootLegendary: 'sfx-loot-legendary',
  swing: 'sfx-swing',
  open: 'sfx-open',
} as const;

export const MUSIC_KEYS = {
  hub: 'music-hub',
  combat: 'music-combat',
  rift: 'music-rift',
  boss: 'music-boss',
} as const;

type MusicTrack = keyof typeof MUSIC_KEYS;

/**
 * Lazily loaded per track on first playMusic (not Boot preload).
 * OGG primary (bun run audio:ogg), WAV fallback for engines
 * without Vorbis decode — Phaser picks the first playable URL.
 */
export const MUSIC_PATHS: Record<MusicTrack, string[]> = {
  hub: ['assets/audio/music/hub.ogg', 'assets/audio/music/hub.wav'],
  combat: ['assets/audio/music/combat.ogg', 'assets/audio/music/combat.wav'],
  rift: ['assets/audio/music/rift.ogg', 'assets/audio/music/rift.wav'],
  boss: ['assets/audio/music/boss.ogg', 'assets/audio/music/boss.wav'],
};

type MusicFallbackHandle = {
  setGain: (volume: number) => void;
  stop: () => void;
};

/**
 * SFX + music bus. Prefers Phaser-loaded audio files when a scene is
 * bound; falls back to WebAudio beeps / soft pads so settings still
 * work without assets.
 */
class AudioBus {
  private ctx: AudioContext | null = null;
  private scene: Phaser.Scene | null = null;
  private music: Phaser.Sound.BaseSound | null = null;
  private musicTrack: MusicTrack | null = null;
  private musicFallback: MusicFallbackHandle | null = null;
  /** Music key → scene whose loader it was queued on. */
  private musicLoads = new Map<string, Phaser.Scene>();

  /** Call from BootScene (or any scene with the audio cache). */
  bind(scene: Phaser.Scene): void {
    this.scene = scene;
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
  ): void {
    const gainAmt = settingsStore.sfxGain();
    if (gainAmt <= 0.001) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    gain.gain.exponentialRampToValueAtTime(0.15 * gainAmt, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playSfx(key: string, fallback: () => void, rate = 1): void {
    const gainAmt = settingsStore.sfxGain();
    if (gainAmt <= 0.001) return;
    const scene = this.scene;
    if (scene?.cache?.audio?.exists(key)) {
      try {
        scene.sound.play(key, { volume: gainAmt, rate });
        return;
      } catch {
        // fall through to beep
      }
    }
    fallback();
  }

  uiClick(): void {
    this.playSfx(SFX_KEYS.uiClick, () => this.playTone(520, 0.05, 'triangle'));
  }

  hit(): void {
    // Slight pitch variance so pack multi-hits don't sound identical.
    const rate = 0.94 + Math.random() * 0.12;
    this.playSfx(
      SFX_KEYS.hit,
      () => this.playTone(180 * rate, 0.08, 'square'),
      rate,
    );
  }

  swing(): void {
    const rate = 0.96 + Math.random() * 0.08;
    this.playSfx(
      SFX_KEYS.swing,
      () => this.playTone(220 * rate, 0.06, 'sawtooth'),
      rate,
    );
  }

  open(): void {
    this.playSfx(SFX_KEYS.open, () => this.playTone(300, 0.08, 'triangle'));
  }

  /** Hub → rift portal sting (rising). */
  portalEnter(): void {
    this.playSfx(SFX_KEYS.skill, () => {
      this.playTone(260, 0.09, 'sine');
      setTimeout(() => this.playTone(400, 0.1, 'triangle'), 55);
      setTimeout(() => this.playTone(560, 0.12, 'sine'), 120);
    });
  }

  /** Exit portal open / leave rift (falling). */
  portalExit(): void {
    this.playSfx(SFX_KEYS.open, () => {
      this.playTone(520, 0.08, 'sine');
      setTimeout(() => this.playTone(360, 0.1, 'triangle'), 70);
      setTimeout(() => this.playTone(240, 0.12, 'sine'), 140);
    });
  }

  skill(): void {
    this.playSfx(SFX_KEYS.skill, () => {
      this.playTone(320, 0.07, 'sawtooth');
      setTimeout(() => this.playTone(480, 0.06, 'triangle'), 40);
    });
  }

  levelUp(): void {
    this.playSfx(SFX_KEYS.levelUp, () => {
      this.playTone(440, 0.08, 'sine');
      setTimeout(() => this.playTone(660, 0.1, 'sine'), 80);
    });
  }

  death(): void {
    this.playSfx(SFX_KEYS.death, () => {
      this.playTone(110, 0.28, 'sawtooth');
      setTimeout(() => this.playTone(70, 0.35, 'triangle'), 90);
    });
  }

  /** Gear / chest drop sting — pitch rises with rarity weight. */
  loot(rarity: 'common' | 'magic' | 'rare' | 'legendary' = 'common'): void {
    const key =
      rarity === 'legendary'
        ? SFX_KEYS.lootLegendary
        : rarity === 'rare'
          ? SFX_KEYS.lootRare
          : rarity === 'magic'
            ? SFX_KEYS.lootMagic
            : SFX_KEYS.loot;
    this.playSfx(key, () => {
      const base =
        rarity === 'legendary'
          ? 620
          : rarity === 'rare'
            ? 520
            : rarity === 'magic'
              ? 440
              : 360;
      this.playTone(base, 0.06, 'sine');
      setTimeout(() => this.playTone(base * 1.35, 0.09, 'triangle'), 45);
      if (rarity === 'rare' || rarity === 'legendary') {
        setTimeout(() => this.playTone(base * 1.7, 0.1, 'sine'), 100);
      }
    });
  }

  musicGain(): number {
    const s = settingsStore.get();
    if (s.mute) return 0;
    return s.masterVolume * s.musicVolume;
  }

  private stopMusicFallback(): void {
    if (!this.musicFallback) return;
    this.musicFallback.stop();
    this.musicFallback = null;
  }

  /**
   * Soft looping pad when Phaser music WAV is missing / failed to load.
   * Quiet under SFX; hub = sine drone, combat = triangle tension.
   */
  private startMusicFallback(track: MusicTrack): void {
    this.stopMusicFallback();
    const ctx = this.ensure();
    this.musicTrack = track;
    if (!ctx) return;
    const vol = this.musicGain();
    if (vol <= 0.001) return;

    const freqs = musicFallbackFreqs(track);
    const master = ctx.createGain();
    master.gain.value = Math.max(0.0001, 0.045 * vol);
    master.connect(ctx.destination);
    const oscs: OscillatorNode[] = [];
    const type: OscillatorType = track === 'hub' ? 'sine' : 'triangle';
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = f;
      g.gain.value = 0.45;
      osc.connect(g);
      g.connect(master);
      osc.start();
      oscs.push(osc);
    }
    this.musicFallback = {
      setGain: (v) => {
        master.gain.value = Math.max(0.0001, 0.045 * v);
      },
      stop: () => {
        for (const o of oscs) {
          try {
            o.stop();
          } catch {
            /* already stopped */
          }
        }
        try {
          master.disconnect();
        } catch {
          /* already disconnected */
        }
      },
    };
  }

  /**
   * Queue the track's WAV on the bound scene's loader (once per
   * scene). The fallback pad covers playback until it lands; a
   * load failure simply keeps the pad (cache check in promote).
   */
  private ensureMusicLoaded(track: MusicTrack): void {
    const scene = this.scene;
    if (!scene) return;
    const key = MUSIC_KEYS[track];
    const hasCache = !!scene.cache?.audio?.exists(key);
    if (hasCache) this.musicLoads.delete(key);
    const plan = planMusicLoad({
      hasCache,
      queuedOnBoundScene: this.musicLoads.get(key) === scene,
    });
    if (plan === 'none') return;
    this.musicLoads.set(key, scene);
    scene.load.audio(key, MUSIC_PATHS[track]);
    scene.load.once('complete', () => {
      this.musicLoads.delete(key);
      this.promoteLoadedMusic();
    });
    scene.load.start();
  }

  /** Swap the fallback pad for the real loop once its WAV lands. */
  private promoteLoadedMusic(): void {
    const track = this.musicTrack;
    const scene = this.scene;
    if (!track || !scene) return;
    if (this.music && this.musicTrack === track) return;
    const key = MUSIC_KEYS[track];
    if (!scene.cache?.audio?.exists(key)) return;
    this.stopMusicFallback();
    const vol = this.musicGain();
    if (vol <= 0.001) return; // applyMusicVolume recreates on unmute
    try {
      this.music = scene.sound.add(key, { loop: true, volume: vol });
      this.music.play();
    } catch {
      this.music = null;
      this.startMusicFallback(track);
    }
  }
  /** Crossfade / swap hub vs combat loops. */
  playMusic(track: MusicTrack): void {
    this.ensureMusicLoaded(track);
    const scene = this.scene;
    const key = MUSIC_KEYS[track];
    const hasCache = !!scene?.cache?.audio?.exists(key);
    if (this.musicTrack === track && (this.music || this.musicFallback)) {
      this.applyMusicVolume();
      return;
    }
    this.stopMusic();
    const vol = this.musicGain();
    const mode = resolveMusicPlayback({ hasCache, volume: vol });
    if (mode === 'deferred') {
      this.musicTrack = track;
      return;
    }
    if (mode === 'fallback' || !scene) {
      this.startMusicFallback(track);
      return;
    }
    try {
      this.music = scene.sound.add(key, { loop: true, volume: vol });
      this.music.play();
      this.musicTrack = track;
    } catch {
      this.music = null;
      this.startMusicFallback(track);
    }
  }

  /**
   * Push current musicGain into the playing loop. If volume was 0 when
   * playMusic ran (no BaseSound yet), recreate the track once gain > 0.
   */
  applyMusicVolume(): void {
    const vol = this.musicGain();
    const track = this.musicTrack;
    const scene = this.scene;

    if (this.musicFallback) {
      this.musicFallback.setGain(vol);
      return;
    }

    if (!this.music && track && vol > 0.001) {
      const key = MUSIC_KEYS[track];
      const hasCache = !!scene?.cache?.audio?.exists(key);
      if (!hasCache || !scene) {
        this.ensureMusicLoaded(track);
        this.startMusicFallback(track);
        return;
      }
      try {
        this.music = scene.sound.add(key, { loop: true, volume: vol });
        this.music.play();
      } catch {
        this.music = null;
        this.startMusicFallback(track);
      }
      return;
    }

    if (!this.music) return;
    if ('setVolume' in this.music) {
      (this.music as Phaser.Sound.WebAudioSound).setVolume(vol);
    }
    if (vol <= 0.001 && this.music.isPlaying) this.music.pause();
    else if (vol > 0.001 && this.music.isPaused) this.music.resume();
  }

  stopMusic(): void {
    this.stopMusicFallback();
    if (this.music) {
      this.music.stop();
      this.music.destroy();
      this.music = null;
    }
    this.musicTrack = null;
  }
}

export const audioBus = new AudioBus();
