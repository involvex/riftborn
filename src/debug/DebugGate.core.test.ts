import { describe, expect, test } from 'bun:test';
import { isSmokeQuery, shouldInstallRiftbornDebug } from './DebugGate';

describe('shouldInstallRiftbornDebug', () => {
  test('installs in DEV even without smoke', () => {
    expect(shouldInstallRiftbornDebug({ isDev: true, smoke: false })).toBe(
      true,
    );
  });

  test('installs on smoke query in production', () => {
    expect(shouldInstallRiftbornDebug({ isDev: false, smoke: true })).toBe(
      true,
    );
  });

  test('skips production without smoke', () => {
    expect(shouldInstallRiftbornDebug({ isDev: false, smoke: false })).toBe(
      false,
    );
  });
});

describe('isSmokeQuery', () => {
  test('detects smoke param', () => {
    expect(isSmokeQuery('?smoke=1')).toBe(true);
    expect(isSmokeQuery('?foo=1&smoke')).toBe(true);
    expect(isSmokeQuery('?touch=1')).toBe(false);
    expect(isSmokeQuery('')).toBe(false);
  });
});
