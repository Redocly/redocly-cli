import { build } from 'esbuild';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { redocly } = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf-8'));

rmSync(path.join(packageDir, 'lib'), { recursive: true, force: true });

const result = await build({
  absWorkingDir: packageDir,
  entryPoints: ['src/index.ts'],
  outdir: 'lib',
  chunkNames: 'chunks/[hash]',
  bundle: true,
  splitting: true,
  platform: 'node',
  format: 'esm',
  target: 'node22.13',
  minify: true,
  keepNames: false,
  metafile: true,
  define: {
    'process.env.REDOCLY_CLI_BUILD_ENV': JSON.stringify(process.env.BUILD_ENV ?? 'development'),
  },
  // Avoid errors when external dependencies use CJS syntax.
  banner: {
    js: [
      "import { createRequire as __createRequire } from 'node:module';",
      "import { fileURLToPath as __fileURLToPath } from 'node:url';",
      "import { dirname as __pathDirname } from 'node:path';",
      'const require = __createRequire(import.meta.url);',
      'var __filename = __fileURLToPath(import.meta.url);',
      'var __dirname = __pathDirname(__filename);',
    ].join('\n'),
  },
  logLevel: 'info',
});

// The startup chunks are the entry chunk and every chunk it reaches through static imports.
const startupChunks = new Set(['lib/index.js']);
for (const chunkPath of startupChunks) {
  for (const chunkImport of result.metafile.outputs[chunkPath].imports) {
    if (chunkImport.kind === 'import-statement' && !chunkImport.external) {
      startupChunks.add(chunkImport.path);
    }
  }
}
const startupInputs = [...startupChunks].flatMap((chunkPath) =>
  Object.keys(result.metafile.outputs[chunkPath].inputs)
);
for (const packageName of ['redoc', 'undici', 'graphql', '@babel/parser']) {
  if (startupInputs.some((inputPath) => inputPath.includes(`node_modules/${packageName}/`))) {
    throw new Error(
      `${packageName} leaked into the startup chunks — check for stray static imports of it`
    );
  }
}

const allInputs = Object.values(result.metafile.outputs).flatMap((chunk) =>
  Object.keys(chunk.inputs)
);

const seenPkgRoots = new Set();
const licenseGroups = new Map();

for (const relInput of allInputs) {
  const absInput = path.resolve(packageDir, relInput).replace(/\\/g, '/');
  const pkgRootMatch = absInput.match(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)/);
  if (!pkgRootMatch) continue;
  const pkgRoot = pkgRootMatch[1];
  if (seenPkgRoots.has(pkgRoot)) continue;
  seenPkgRoots.add(pkgRoot);

  const pkgJsonPath = path.join(pkgRoot, 'package.json');
  if (!existsSync(pkgJsonPath)) continue;

  const name = pkgRoot.replace(/^.*\/node_modules\//, '');
  const { version, license } = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'));
  const spdx = license ?? 'unknown';
  const licenseText = findLicenseText(pkgRoot);
  const copyrightLine = licenseText?.match(/Copyright.+/i)?.[0]?.trim();

  if (!licenseGroups.has(spdx)) {
    licenseGroups.set(spdx, { text: licenseText, packages: [] });
  }
  const entry = copyrightLine ? `${name}@${version} — ${copyrightLine}` : `${name}@${version}`;
  licenseGroups.get(spdx).packages.push(entry);
}

const sections = [...licenseGroups.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([spdx, { text, packages }]) => {
    const packageList = packages
      .sort()
      .map((pkg) => `  ${pkg}`)
      .join('\n');
    const licenseBody = text ?? '(no license text found)';
    return `${'='.repeat(
      60
    )}\n${spdx}\n\nPackages:\n${packageList}\n\nLicense text:\n${licenseBody}`;
  });

writeFileSync(
  path.join(packageDir, 'THIRD_PARTY_NOTICES'),
  `Third-party software bundled in @redocly/cli\n\n${sections.join('\n\n')}\n`
);

cpSync(
  path.join(packageDir, '..', 'client-generator', 'eject-assets'),
  path.join(packageDir, 'lib', 'eject-assets'),
  { recursive: true }
);

cpSync(
  fileURLToPath(import.meta.resolve('redoc/bundles/redoc.standalone.js')),
  path.join(packageDir, 'lib', 'chunks', 'redoc.standalone.js')
);

for (const skill of redocly.bundledSkills) {
  const skillDir = path.join(packageDir, '..', '..', '.claude', 'skills', skill);
  if (!existsSync(path.join(skillDir, 'SKILL.md'))) {
    throw new Error(`The bundled skill ${skill} has no SKILL.md in ${skillDir}`);
  }
  for (const entry of readdirSync(skillDir, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const filePath = path.join(entry.parentPath, entry.name);
    const relativePath = path.relative(skillDir, filePath);
    if (relativePath.split(path.sep).some((segment) => segment.startsWith('.'))) continue;
    const isShippable =
      entry.isFile() &&
      redocly.skillFileExtensions.includes(path.extname(entry.name).toLowerCase());
    if (!isShippable) {
      throw new Error(
        `The bundled skill ${skill} has a file that the package cannot ship: ${relativePath}`
      );
    }
  }
  cpSync(skillDir, path.join(packageDir, 'lib', 'skills', skill), {
    recursive: true,
    filter: (sourcePath) => !path.basename(sourcePath).startsWith('.'),
  });
}

// `dictionary-en` reads its Hunspell data with `new URL(..., import.meta.url)`,
// so the two data files must sit next to the chunk esbuild bundled it into.
const dictionaryEntry = 'node_modules/dictionary-en/index.js';
let dictionaryOutput;
let dictionaryInput;
for (const [outputPath, chunk] of Object.entries(result.metafile.outputs)) {
  const match = Object.keys(chunk.inputs).find((inputPath) =>
    inputPath.replace(/\\/g, '/').endsWith(dictionaryEntry)
  );
  if (match) {
    dictionaryOutput = outputPath;
    dictionaryInput = match;
    break;
  }
}
if (!dictionaryOutput) {
  throw new Error('dictionary-en is no longer bundled — drop the data-file copy below');
}
const dictionaryRoot = path.dirname(path.resolve(packageDir, dictionaryInput));
const dictionaryOutDir = path.dirname(path.resolve(packageDir, dictionaryOutput));
for (const dataFile of ['index.aff', 'index.dic']) {
  cpSync(path.join(dictionaryRoot, dataFile), path.join(dictionaryOutDir, dataFile));
}

function findLicenseText(pkgRoot) {
  for (const filename of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENCE.md']) {
    const licensePath = path.join(pkgRoot, filename);
    if (existsSync(licensePath)) return readFileSync(licensePath, 'utf-8').trimEnd();
  }
  return null;
}
