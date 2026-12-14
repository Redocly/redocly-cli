import { lookup } from 'mime-types';
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';

export async function getFileBody(filePath: string): Promise<File> {
  if (!existsSync(filePath)) {
    throw new Error(`File ${filePath} doesn't exist or isn't readable.`);
  }

  return new File([readFileSync(filePath)], basename(filePath), {
    type: lookup(filePath) || '',
  });
}
