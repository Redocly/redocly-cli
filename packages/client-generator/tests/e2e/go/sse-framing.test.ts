import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const runtimeDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../src/generators/go/runtime'
);

// Each stream is a list of chunks; the CRLF in the last one is split between two of them.
const program = `package client

import (
	"io"
	"net/http"
	"reflect"
	"testing"
)

type chunks []string

func (c *chunks) Read(p []byte) (int, error) {
	if len(*c) == 0 {
		return 0, io.EOF
	}
	n := copy(p, (*c)[0])
	*c = (*c)[1:]
	return n, nil
}

func TestSSEFraming(t *testing.T) {
	for _, stream := range []chunks{
		{"data: a\\r\\ndata: b\\r\\n\\r\\ndata: c\\r\\n\\r\\n"},
		{"data: a\\rdata: b\\r\\rdata: c\\r\\r"},
		{"data: a\\r", "\\ndata: b\\r", "\\n\\r", "\\ndata: c\\r\\n\\r\\n"},
	} {
		open := func(map[string]string) (*http.Response, error) {
			return &http.Response{StatusCode: 200, Body: io.NopCloser(&stream)}, nil
		}
		var got []any
		iterSSE(open, false)(func(event ServerSentEvent, err error) bool {
			if err != nil {
				t.Fatal(err)
			}
			got = append(got, event.Data)
			return true
		})
		if want := []any{"a\\nb", "c"}; !reflect.DeepEqual(got, want) {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}
`;

describe('Go runtime SSE framing', () => {
  let workDir = '';

  beforeAll(() => {
    workDir = mkdtempSync(join(tmpdir(), 'go-sse-'));
    copyFileSync(join(runtimeDir, 'go.mod'), join(workDir, 'go.mod'));
    copyFileSync(join(runtimeDir, 'runtime.go'), join(workDir, 'runtime.go'));
    writeFileSync(join(workDir, 'sse_test.go'), program);
  });

  afterAll(() => rmSync(workDir, { recursive: true, force: true }));

  it(
    'splits CRLF and CR streams into the same events as LF streams',
    () => {
      const result = spawnSync('go', ['test', './...'], { cwd: workDir, encoding: 'utf-8' });

      expect(result.status, result.stdout + result.stderr).toBe(0);
    },
    // The first build on a cold cache compiles the standard library.
    180_000
  );
});
