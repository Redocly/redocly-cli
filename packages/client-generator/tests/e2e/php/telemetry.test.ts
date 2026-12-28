import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { copyConsumer, readDescription, writeGeneratedFiles } from '../helpers/helpers.js';
import { describeTelemetryRuns, runTelemetryConsumer } from '../helpers/telemetry-sink.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
let workDir = '';

describe("generate-client php generator, telemetry: 'on' against a local OTLP sink", () => {
  beforeAll(async () => {
    workDir = copyConsumer(join(__dirname, 'consumer-telemetry'));
    writeGeneratedFiles(
      join(workDir, 'client'),
      await generateClient({
        api: await readDescription(join(__dirname, '../fixtures/base.yaml')),
        outputFileName: 'client.ts',
        generators: ['php'],
        telemetry: 'on',
      })
    );
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it('client.telemetry.php passes php -l, and PHPStan level 5 with the client it extends', () => {
    const telemetryFile = join(workDir, 'client/client.telemetry.php');
    const lint = spawnSync('php', ['-l', telemetryFile], { encoding: 'utf-8' });
    expect(lint.status, `${lint.stdout}\n${lint.stderr}`).toBe(0);
    const analyse = spawnSync(
      'phpstan',
      [
        'analyse',
        '--no-progress',
        '--level=5',
        '--memory-limit=1G',
        telemetryFile,
        join(workDir, 'client/client.php'),
      ],
      { encoding: 'utf-8' }
    );
    expect(analyse.status, `${analyse.stdout}\n${analyse.stderr}`).toBe(0);
  });

  it('counts the calls of a client without the middleware after register', async () => {
    const requests = await runTelemetryConsumer(
      'php',
      (serverUrl, sinkUrl) => [join(workDir, 'telemetry.php'), serverUrl, sinkUrl, 'registered'],
      [503, 200]
    );
    expect(requests).toHaveLength(2);
    expect(requests[1][0]).toMatchObject({
      'cloudevents.event_data.operation.id': 'listPets',
      'cloudevents.event_data.operation.calls': 2,
      'cloudevents.event_data.operation.attempts': 3,
    });
  });

  describeTelemetryRuns(
    (statuses, env) =>
      runTelemetryConsumer(
        'php',
        (serverUrl, sinkUrl) => [join(workDir, 'telemetry.php'), serverUrl, sinkUrl],
        statuses,
        env
      ),
    'php',
    'php'
  );
});
