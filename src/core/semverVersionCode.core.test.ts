import { describe, expect, test } from 'bun:test';
import { semverToVersionCode } from '../../scripts/sync-version.mjs';

describe('semverToVersionCode', () => {
  test('maps 0.2.2 to monotonic Android versionCode', () => {
    expect(semverToVersionCode('0.2.2')).toBe(202);
  });

  test('maps 1.0.0 above prior 0.x codes', () => {
    expect(semverToVersionCode('1.0.0')).toBe(10000);
  });

  test('rejects non-semver', () => {
    expect(() => semverToVersionCode('v0.2.2')).toThrow(/Invalid semver/);
  });
});
