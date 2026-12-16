import { isAbsoluteUrl, logger, type Config } from '@redocly/openapi-core';
import { cyan, green } from 'colorette';
import { existsSync, mkdirSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as process from 'node:process';
import { compare, valid } from 'semver';

import { renderBanner } from './banner.js';
import { DEFAULT_FETCH_TIMEOUT, REDOCLY_HOME_FOLDER } from './constants.js';
import { cleanColors } from './miscellaneous.js';
import { version, name } from './package.js';
import { isStandaloneBinary } from './platform.js';

// Each user sees an announcement once, until its text changes.
const ANNOUNCEMENT = [
  'New: find breaking changes in your API before you release it.',
  '',
  `  ${cyan('redocly diff main:openapi.yaml openapi.yaml')}`,
  '',
  'The command compares two API descriptions: files, URLs,',
  'or Git revisions. It rates each change as major, minor, or patch.',
  '',
  'Docs: https://redocly.com/docs/cli/commands/diff',
];
// Each user whose config takes a file from another folder sees the notice once.
const CONFIG_PATHS_NOTICE = [
  'Paths in a config file included with $ref or extends are now resolved',
  'from the folder of that file, not from the folder of the root config file.',
  'Your config includes a file from another folder: check the paths in it.',
  'Learn more: https://redocly.com/docs/cli/configuration#split-up-the-configuration-file',
];

const VERSION_CACHE_FILE = 'redocly-cli-version';
const SHOWN_ANNOUNCEMENT_FILE = join(homedir(), REDOCLY_HOME_FOLDER, 'announcement');
const SHOWN_CONFIG_PATHS_NOTICE_FILE = join(homedir(), REDOCLY_HOME_FOLDER, 'config-paths-notice');
const INTERVAL_TO_CHECK = 1000 * 60 * 60 * 12;
const SHOULD_NOT_NOTIFY =
  process.env.NODE_ENV === 'test' ||
  process.env.CI ||
  !process.stderr.isTTY ||
  !!process.env.LAMBDA_TASK_ROOT ||
  process.env.REDOCLY_SUPPRESS_NOTIFICATIONS === 'true' ||
  /* deprecated */ process.env.REDOCLY_SUPPRESS_UPDATE_NOTICE === 'true';

// The announcement waits until the CLI is up to date.
export const notify = () => {
  if (SHOULD_NOT_NOTIFY) {
    return;
  }
  const latestVersion = valid(readFileIfExists(join(tmpdir(), VERSION_CACHE_FILE)));
  if (latestVersion && isNewVersionAvailable(version, latestVersion)) {
    showUpdateBanner(latestVersion);
  } else {
    showBannerOnce(ANNOUNCEMENT, SHOWN_ANNOUNCEMENT_FILE);
  }
};

export const notifyOfConfigPaths = ({ document, resolvedRefMap }: Config) => {
  if (SHOULD_NOT_NOTIFY || !document || !resolvedRefMap) {
    return;
  }
  const rootDir = dirname(document.source.absoluteRef);
  const includesFileFromAnotherFolder = [...resolvedRefMap.values()].some((ref) => {
    const file = ref.document?.source.absoluteRef;
    return file && !isAbsoluteUrl(file) && dirname(file) !== rootDir;
  });
  if (includesFileFromAnotherFolder) {
    showBannerOnce(CONFIG_PATHS_NOTICE, SHOWN_CONFIG_PATHS_NOTICE_FILE);
  }
};

const readFileIfExists = (path: string): string | undefined => {
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return undefined;
  }
};

const showUpdateBanner = (latest: string) => {
  logger.info(
    renderBanner([
      `A new version of ${cyan('Redocly CLI')} (${green(latest)}) is available.`,
      isStandaloneBinary
        ? `Download it: ${cyan(`https://github.com/Redocly/redocly-cli/releases/tag/%40redocly%2Fcli%40${latest}`)}`
        : `Update now: \`${cyan('npm i -g @redocly/cli@latest')}\`.`,
      `Changelog: https://redocly.com/docs/cli/changelog/`,
    ])
  );
};

const showBannerOnce = (lines: string[], shownFile: string) => {
  // Without colors, because a run without color support would record different text.
  const text = cleanColors(lines.join('\n'));
  if (readFileIfExists(shownFile) === text) {
    return;
  }
  try {
    mkdirSync(dirname(shownFile), { recursive: true });
    writeFileSync(shownFile, text);
  } catch {
    // Without the record, the banner would show on every run.
    return;
  }
  logger.info(renderBanner(lines));
};

const isNewVersionAvailable = (current: string, latest: string) => compare(current, latest) < 0;

const getLatestVersion = async (packageName: string): Promise<string | undefined> => {
  const latestUrl = `https://registry.npmjs.org/${packageName}/latest`;

  try {
    const { fetchWithTimeout } = await import('./fetch-with-timeout.js');
    const response = await fetchWithTimeout(latestUrl, { timeout: DEFAULT_FETCH_TIMEOUT });
    const info = await response.json();

    return info.version;
  } catch {
    // Do nothing
    return;
  }
};

export const cacheLatestVersion = () => {
  if (!isNeedToBeCached() || SHOULD_NOT_NOTIFY) {
    return;
  }

  getLatestVersion(name)
    .then((version) => {
      if (version) {
        const lastCheckFile = join(tmpdir(), VERSION_CACHE_FILE);
        writeFileSync(lastCheckFile, version);
      }
    })
    .catch(() => {});
};

const isNeedToBeCached = (): boolean => {
  try {
    // Last version from npm is stored in a file in the OS temp folder
    const versionFile = join(tmpdir(), VERSION_CACHE_FILE);

    if (!existsSync(versionFile)) {
      return true;
    }

    const now = new Date().getTime();
    const stats = statSync(versionFile);
    const lastCheck = stats.mtime.getTime();

    return now - lastCheck >= INTERVAL_TO_CHECK;
  } catch (e) {
    return false;
  }
};
