// Copied from @redocly/cli.
import {
  Agent,
  type FormData as UndiciFormData,
  ProxyAgent,
  type RequestInit as UndiciRequestInit,
  fetch,
} from 'undici';

import { DEFAULT_FETCH_TIMEOUT } from './constants.js';
import { getProxyUrl, shouldBypassProxy } from './proxy-env.js';

export type FetchWithTimeoutOptions = Omit<RequestInit, 'body'> & {
  body?: BodyInit | UndiciFormData;
  timeout?: number;
};

// All requests share one pool. Sequential requests reuse an open connection.
// Idle connections stay open longer than the 5 s interval of the push status poll.
const agent = new Agent({ keepAliveTimeout: 30_000, connect: { timeout: DEFAULT_FETCH_TIMEOUT } });

export default async (url: string, { timeout, ...options }: FetchWithTimeoutOptions = {}) => {
  const proxyUrl = getProxyUrl();
  const dispatcher =
    proxyUrl && !shouldBypassProxy(url) ? new ProxyAgent({ uri: proxyUrl }) : agent;

  try {
    // undici declares its own Fetch API types, which do not match the global ones callers use.
    const res = await fetch(url, {
      signal: timeout ? AbortSignal.timeout(timeout) : undefined,
      ...options,
      dispatcher,
    } as UndiciRequestInit);

    return res as unknown as Response;
  } catch (error) {
    // A request that times out while a proxy is still opening the tunnel leaves that socket
    // open, and the open socket keeps the process alive.
    if (dispatcher !== agent) {
      await dispatcher.destroy();
    }
    throw error;
  }
};
