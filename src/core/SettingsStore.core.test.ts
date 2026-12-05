import { beforeAll, describe, expect, test } from 'bun:test';
import {
  DEFAULT_HOTKEYS,
  DEFAULT_SETTINGS,
  SettingsStore,
  cycleAutoSellThreshold,
  cycleShakeStrength,
  parseAutoSellThreshold,
  parseShakeStrength,
  shakeStrengthLabel,
} from './SettingsStore';

function installMemoryLocalStorage(): void {
  const store = new Map<string, string>();
  const api = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    key(i: number) {
      return [...store.keys()][i] ?? null;
    },
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: api,
    configurable: true,
  });
}

describe('parseShakeStrength', () => {
  test('migrates legacy screenShake false to Off', () => {
    expect(parseShakeStrength({ screenShake: false })).toBe(0);
  });

  test('migrates legacy screenShake true to Full', () => {
    expect(parseShakeStrength({ screenShake: true })).toBe(1);
  });

  test('prefers explicit shakeStrength over legacy flag', () => {
    expect(parseShakeStrength({ shakeStrength: 0.5, screenShake: false })).toBe(
      0.5,
    );
  });

  test('missing fields default to Full', () => {
    expect(parseShakeStrength({})).toBe(1);
  });
});

describe('cycleShakeStrength', () => {
  test('cycles Full → Off → Low → Full', () => {
    expect(cycleShakeStrength(1)).toBe(0);
    expect(cycleShakeStrength(0)).toBe(0.5);
    expect(cycleShakeStrength(0.5)).toBe(1);
  });
});

describe('shakeStrengthLabel', () => {
  test('labels Off / Low / Full', () => {
    expect(shakeStrengthLabel(0)).toBe('Off');
    expect(shakeStrengthLabel(0.5)).toBe('Low');
    expect(shakeStrengthLabel(1)).toBe('Full');
  });
});

describe('autoSellThreshold settings', () => {
  test('parse migrates autoSellJunk and cycles Off/Common/Magic+', () => {
    expect(parseAutoSellThreshold({ autoSellJunk: true })).toBe('common');
    expect(parseAutoSellThreshold({ autoSellThreshold: 'magic' })).toBe(
      'magic',
    );
    expect(cycleAutoSellThreshold('off')).toBe('common');
    expect(cycleAutoSellThreshold('common')).toBe('magic');
    expect(cycleAutoSellThreshold('magic')).toBe('off');
  });
});

describe('showFps setting', () => {
  test('defaults Off', () => {
    expect(DEFAULT_SETTINGS.showFps).toBe(false);
  });
});

describe('resetHotkeys', () => {
  beforeAll(() => {
    installMemoryLocalStorage();
  });

  test('restores keybinds without wiping other settings', () => {
    const store = new SettingsStore();
    store.save({
      masterVolume: 0.2,
      mute: true,
      showFps: true,
      hotkeys: { ...DEFAULT_HOTKEYS, gather: 'F', inventory: 'B' },
    });
    store.resetHotkeys();
    const s = store.get();
    expect(s.hotkeys).toEqual(DEFAULT_HOTKEYS);
    expect(s.masterVolume).toBe(0.2);
    expect(s.mute).toBe(true);
    expect(s.showFps).toBe(true);
  });
});
