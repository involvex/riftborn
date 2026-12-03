/**
 * One version source: root package.json → mobile package + Gradle.
 *
 * Usage: bun run version:sync
 * Bump only the root "version", then run this before tag / mobile:build.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string} version semver X.Y.Z */
export function semverToVersionCode(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version.trim());
  if (!m) {
    throw new Error(`Invalid semver version: ${JSON.stringify(version)}`);
  }
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, data) {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function syncVersionFromRoot(repoRoot = root) {
  const rootPkgPath = join(repoRoot, 'package.json');
  const mobilePkgPath = join(repoRoot, 'mobile', 'package.json');
  const gradlePath = join(repoRoot, 'mobile', 'android', 'app', 'build.gradle');

  const rootPkg = readJson(rootPkgPath);
  const version = rootPkg.version;
  if (typeof version !== 'string' || !version) {
    throw new Error('Root package.json missing version');
  }
  const versionCode = semverToVersionCode(version);

  const mobilePkg = readJson(mobilePkgPath);
  if (mobilePkg.version !== version) {
    mobilePkg.version = version;
    writeJson(mobilePkgPath, mobilePkg);
    console.log(`mobile/package.json → ${version}`);
  } else {
    console.log(`mobile/package.json already ${version}`);
  }

  // CI clones without mobile/android (gitignored); prebuild creates it later.
  if (!existsSync(gradlePath)) {
    console.log(
      'Skip Gradle (no mobile/android — run again after expo prebuild)',
    );
  } else {
    const gradle = readFileSync(gradlePath, 'utf8');
    const nextGradle = gradle
      .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
      .replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
    if (nextGradle === gradle) {
      console.log(
        `Gradle already versionName "${version}" / versionCode ${versionCode}`,
      );
    } else {
      writeFileSync(gradlePath, nextGradle, 'utf8');
      console.log(
        `Gradle → versionName "${version}" / versionCode ${versionCode}`,
      );
    }
  }

  console.log(
    `Synced version ${version} (versionCode ${versionCode}) from root package.json`,
  );
  return { version, versionCode };
}

if (import.meta.main) {
  syncVersionFromRoot();
}
