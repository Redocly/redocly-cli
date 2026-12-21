import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

import { linkOf, resolveProject, saveLink, type ProjectSource } from '../link.js';
import type { ProjectLink, PublishInput } from '../publish-common.js';

const PLATFORM_URL = 'https://app.cloud.redocly.com';
const ORGANIZATION_ID = 'org_01h1s5z6vf2mm1mz3hevnn9va7';
const PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehm';
const OTHER_PROJECT_ID = 'prj_01hh1t9sa6gwfv5naz04gr7ehn';
const PROJECT = {
  organizationId: ORGANIZATION_ID,
  organizationSlug: 'acme',
  projectId: PROJECT_ID,
  projectSlug: 'docs',
};

const testFolder = process.cwd();
let folder: string;

beforeEach(() => {
  folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'project-link-')));
  process.chdir(folder);
});

afterEach(() => {
  process.chdir(testFolder);
});

function writeFiles(files: Record<string, string>) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    writeFileSync(path.join(folder, file), content);
  }
}

function linkFile(fields: Record<string, string> = {}) {
  return `${JSON.stringify(
    { residency: PLATFORM_URL, organizationId: ORGANIZATION_ID, projectId: PROJECT_ID, ...fields },
    null,
    2
  )}\n`;
}

function folderInput(): PublishInput {
  return { kind: 'folder', folder };
}

function fileInput(file: string): PublishInput {
  return { kind: 'file', folder, api: { path: path.join(folder, file) } };
}

describe('linkOf', () => {
  it.each<{ name: string; projectFlag?: string; files: Record<string, string>; link: ProjectLink }>(
    [
      {
        name: 'the link file of the input, without --project',
        projectFlag: undefined,
        files: { '.redocly/project.json': linkFile() },
        link: { kind: 'project.json', path: '.redocly/project.json', written: false },
      },
      {
        name: 'redocly.yaml, without --project',
        projectFlag: undefined,
        files: {
          'redocly.yaml': `platform:\n  organizationId: ${ORGANIZATION_ID}\n  projectId: ${PROJECT_ID}\n`,
        },
        link: { kind: 'redocly.yaml', path: 'redocly.yaml' },
      },
      {
        name: '--project and no link',
        projectFlag: 'acme/docs',
        files: {},
        link: { kind: 'none', reason: 'not-linked' },
      },
      {
        name: '--project and a link to the same project',
        projectFlag: 'acme/docs',
        files: { '.redocly/project.json': linkFile() },
        link: { kind: 'project.json', path: '.redocly/project.json', written: false },
      },
      {
        name: '--project and a link to another project',
        projectFlag: 'acme/docs',
        files: { '.redocly/project.json': linkFile({ projectId: OTHER_PROJECT_ID }) },
        link: {
          kind: 'none',
          reason: 'linked-to-another-project',
          path: '.redocly/project.json',
          linkedProject: `${ORGANIZATION_ID}/${OTHER_PROJECT_ID}`,
        },
      },
      {
        name: '--project and a link that is not valid',
        projectFlag: 'acme/docs',
        files: { '.redocly/project.json': '{}\n' },
        link: { kind: 'none', reason: 'not-linked' },
      },
    ]
  )('gives the link for $name', async ({ projectFlag, files, link }) => {
    writeFiles(files);

    const source = await resolveProject(projectFlag, folderInput(), PLATFORM_URL);

    expect(linkOf(source as ProjectSource, PROJECT)).toEqual(link);
  });
});

describe('saveLink', () => {
  it('writes the link file of the folder and prints the keys for redocly.yaml', () => {
    writeFiles({ 'redocly.yaml': 'theme: {}\n' });

    expect(saveLink(folderInput(), PROJECT, PLATFORM_URL)).toEqual({
      kind: 'project.json',
      path: '.redocly/project.json',
      written: true,
    });
    expect(readFileSync(path.join(folder, '.redocly/project.json'), 'utf8')).toBe(linkFile());
    expect(process.stderr.write).toHaveBeenCalledWith(
      `To keep the link in redocly.yaml, add:\nplatform:\n  organizationId: ${ORGANIZATION_ID} # acme\n  projectId: ${PROJECT_ID} # docs\n`
    );
  });

  it('replaces the link of the same input', () => {
    writeFiles({
      '.redocly/project.json': linkFile({ projectId: OTHER_PROJECT_ID, input: 'openapi.yaml' }),
    });

    expect(saveLink(fileInput('openapi.yaml'), PROJECT, PLATFORM_URL)).toEqual({
      kind: 'project.json',
      path: '.redocly/project.json',
      written: true,
    });
    expect(readFileSync(path.join(folder, '.redocly/project.json'), 'utf8')).toBe(
      linkFile({ input: 'openapi.yaml' })
    );
  });

  it('does not replace the link of another input', () => {
    writeFiles({ '.redocly/project.json': linkFile({ input: 'orders.yaml' }) });

    expect(saveLink(fileInput('openapi.yaml'), PROJECT, PLATFORM_URL)).toEqual({
      kind: 'none',
      reason: 'file-links-another-input',
      path: '.redocly/project.json',
    });
    expect(readFileSync(path.join(folder, '.redocly/project.json'), 'utf8')).toBe(
      linkFile({ input: 'orders.yaml' })
    );
  });

  it('gives no link for an API alias with a URL root, which has no folder', () => {
    const input: PublishInput = {
      kind: 'alias',
      api: { path: 'https://example.com/openapi.yaml', alias: 'main' },
    };

    expect(saveLink(input, PROJECT, PLATFORM_URL)).toEqual({ kind: 'none', reason: 'not-linked' });
  });

  it('gives no link when the link file cannot be written', () => {
    writeFiles({ '.redocly': 'not a folder\n' });

    expect(saveLink(folderInput(), PROJECT, PLATFORM_URL)).toEqual({
      kind: 'none',
      reason: 'not-linked',
    });
  });
});
