import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const runtimeDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../src/generators/python/runtime'
);

// Each stream is a list of chunks; the CRLF in the last one is split between two of them.
const script = `
import asyncio, contextlib, json, sys
sys.path.insert(0, sys.argv[1])
from _sse import aiter_sse, iter_sse

STREAMS = [
    ["data: a\\r\\ndata: b\\r\\n\\r\\ndata: c\\r\\n\\r\\n"],
    ["data: a\\rdata: b\\r\\rdata: c\\r\\r"],
    ["data: a\\r", "\\ndata: b\\r", "\\n\\r", "\\ndata: c\\r\\n\\r\\n"],
]

class Response:
    status_code = 200
    def __init__(self, chunks):
        self.chunks = chunks
    def iter_text(self):
        yield from self.chunks
    async def aiter_text(self):
        for chunk in self.chunks:
            yield chunk

@contextlib.contextmanager
def sync_stream(chunks):
    yield Response(chunks)

@contextlib.asynccontextmanager
async def async_stream(chunks):
    yield Response(chunks)

async def collect(chunks):
    return [e.data async for e in aiter_sse(lambda _: async_stream(chunks))]

print(json.dumps([[e.data for e in iter_sse(lambda _: sync_stream(c))] for c in STREAMS]))
print(json.dumps([asyncio.run(collect(c)) for c in STREAMS]))
`;

describe('Python runtime SSE framing', () => {
  it('splits CRLF and CR streams into the same events as LF streams', () => {
    const result = spawnSync('python3', ['-c', script, runtimeDir], { encoding: 'utf-8' });

    expect(result.status, result.stderr).toBe(0);
    const expected = Array(3).fill(['a\nb', 'c']);
    const [sync, async] = result.stdout.trim().split('\n');
    expect(JSON.parse(sync)).toEqual(expected);
    expect(JSON.parse(async)).toEqual(expected);
  });
});
