import { createConfig } from '@redocly/openapi-core';
import type * as PlatformIntegration from '@redocly/platform-integration';
import { getPlatformCredentials, getProjectStatus } from '@redocly/platform-integration';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

import { handleProjectStatus } from '../status.js';

vi.mock('@redocly/platform-integration', async () => ({
  ...(await vi.importActual<typeof PlatformIntegration>('@redocly/platform-integration')),
  getPlatformCredentials: vi.fn(),
  getProjectStatus: vi.fn(),
}));

const ORGANIZATION_ID = 'org_01h1s5z6vf2mm1mz3hevnn9va7';
const PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehm';
const OTHER_PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehn';

const testFolder = process.cwd();
let folder: string;

beforeEach(() => {
  folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'project-status-')));
  process.chdir(folder);
  vi.mocked(getPlatformCredentials).mockResolvedValue({ apiKey: 'test-api-key' });
  vi.mocked(getProjectStatus).mockResolvedValue({
    projectId: PROJECT_ID,
    projectSlug: 'docs',
    organizationId: ORGANIZATION_ID,
    organizationSlug: 'acme',
    gitConnected: false,
    canPublishProd: true,
    publishState: 'published',
    siteUrl: 'https://acme-docs.redocly.app',
  });
});

afterEach(() => {
  process.chdir(testFolder);
});

function writeLinkFile(projectId: string) {
  mkdirSync(path.join(folder, '.redocly'));
  writeFileSync(
    path.join(folder, '.redocly/project.json'),
    JSON.stringify({
      residency: 'https://app.cloud.redocly.com',
      organizationId: ORGANIZATION_ID,
      projectId,
    })
  );
}

async function readOutput(project?: string) {
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  await handleProjectStatus({
    argv: { path: folder, project, format: 'stylish' },
    config: await createConfig({}),
    version: '2.0.0',
  });
  return stdout.mock.calls.map(([chunk]) => String(chunk)).join('');
}

describe('project status', () => {
  it('names the link file that links the folder', async () => {
    writeLinkFile(PROJECT_ID);

    expect(await readOutput()).toBe(
      'Logged in: yes, with api-key\nProject: docs\nLink: .redocly/project.json\nState: published\nSite: https://acme-docs.redocly.app\n'
    );
  });

  it('says that a run without --project does not reach a project with no link', async () => {
    expect(await readOutput('acme/docs')).toBe(
      'Logged in: yes, with api-key\nProject: docs\nLink: none\nState: published\nSite: https://acme-docs.redocly.app\n'
    );
  });

  it('names the other project of the link with --project', async () => {
    writeLinkFile(OTHER_PROJECT_ID);

    expect(await readOutput('acme/docs')).toBe(
      `Logged in: yes, with api-key\nProject: docs\nLink: none, .redocly/project.json links ${ORGANIZATION_ID}/${OTHER_PROJECT_ID}\nState: published\nSite: https://acme-docs.redocly.app\n`
    );
  });
});
