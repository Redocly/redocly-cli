import picomatch from 'picomatch';

import type { HttpResolveConfig } from '../config/index.js';
import { env } from '../env.js';

export async function readFileFromUrl(url: string, config: HttpResolveConfig) {
  const headers: Record<string, string> = {};
  for (const header of config.headers) {
    if (match(url, header.matches)) {
      headers[header.name] =
        header.envVariable !== undefined ? env[header.envVariable] || '' : header.value;
    }
  }

  const req = await (config.customFetch || fetch)(url, {
    headers: headers,
  }).catch((error: Error) => {
    // The `fetch` message names neither the URL nor the cause, such as a refused connection.
    const cause = error.cause instanceof Error ? error.cause.message : error.message;
    throw new Error(`Failed to load ${url}: ${cause}`);
  });

  if (!req.ok) {
    throw new Error(`Failed to load ${url}: ${req.status} ${req.statusText}`);
  }

  return { body: await req.text(), mimeType: req.headers.get('content-type') };
}

function match(url: string, pattern: string) {
  if (!pattern.match(/^https?:\/\//)) {
    // if pattern doesn't specify protocol directly, do not match against it
    url = url.replace(/^https?:\/\//, '');
  }
  return picomatch.isMatch(url, pattern);
}
