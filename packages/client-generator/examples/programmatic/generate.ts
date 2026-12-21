// Generate the client *programmatically* with `generateClient(...)` — the API behind the
// `redocly generate-client` CLI — instead of a `redocly.yaml`. Run: `npm run generate`.
import { generateClient } from '@redocly/client-generator';
import { bundle, loadConfig } from '@redocly/openapi-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const outputFolder = join(import.meta.dirname, 'src/api');

const { bundle: api } = await bundle({
  ref: join(import.meta.dirname, '../_shared/cafe.yaml'),
  config: await loadConfig(),
});

const { files, problems } = await generateClient({
  api,
  outputFileName: 'client.ts',
  outputMode: 'single', // 'single' | 'split'
  argsStyle: 'flat', // 'flat' | 'grouped'
  errorMode: 'throw', // 'throw' | 'result'
  generators: ['typescript'], // add 'zod' | 'tanstack-query' | 'transformers'
});

// An API description with an error generates no files.
const errors = problems.filter(({ severity }) => severity === 'error');
if (errors.length > 0) {
  throw new Error(errors.map(({ message }) => message).join('\n'));
}

for (const { path, content } of files) {
  const filePath = join(outputFolder, path);
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}

console.log(`Wrote ${files.length} file(s) to ${outputFolder}`);
