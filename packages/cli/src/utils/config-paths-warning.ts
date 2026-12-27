import { logger, type Config } from '@redocly/openapi-core';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export function warnAboutConfigPaths({ filesWithRewrittenPaths }: Config) {
  if (process.env.REDOCLY_SUPPRESS_NOTIFICATIONS === 'true' || !filesWithRewrittenPaths.size) {
    return;
  }
  const files = [...filesWithRewrittenPaths].map((ref) =>
    relative(process.cwd(), ref.startsWith('file://') ? fileURLToPath(ref) : ref)
  );
  logger.warn(
    '[WARNING] Paths in a config file included with $ref are now resolved from the folder of that file, not from the folder of the root config file.\n' +
      `Check the paths in: ${files.join(', ')}\n` +
      'Learn more: https://redocly.com/docs/cli/configuration#split-up-the-configuration-file\n\n'
  );
}
