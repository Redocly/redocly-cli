import { readFileFromUrl } from '../read-file-from-url.js';

describe('readFileFromUrl', () => {
  it('names each address of a host that refuses the connection', async () => {
    // `fetch` fails like this for `localhost`, which has an IPv6 and an IPv4 address.
    const refused = new AggregateError([
      new Error('connect ECONNREFUSED ::1:59999'),
      new Error('connect ECONNREFUSED 127.0.0.1:59999'),
    ]);
    const customFetch = () => Promise.reject(new TypeError('fetch failed', { cause: refused }));

    await expect(
      readFileFromUrl('http://localhost:59999/menu.yaml', { headers: [], customFetch })
    ).rejects.toThrow(
      'Failed to load http://localhost:59999/menu.yaml: connect ECONNREFUSED ::1:59999, connect ECONNREFUSED 127.0.0.1:59999'
    );
  });
});
