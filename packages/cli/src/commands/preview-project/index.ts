import { logger } from '@redocly/openapi-core';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { getPackageRunner } from '../../utils/platform.js';
import type { CommandArgs } from '../../wrapper.js';
import { FRAMEWORK_PACKAGE, PRODUCT_NAMES, PRODUCT_PACKAGES } from './constants.js';
import type { PreviewProjectArgv, Product } from './types.js';

export const previewProject = async ({ argv }: CommandArgs<PreviewProjectArgv>) => {
  const { plan, port } = argv;
  const projectDir = resolveProjectDir(argv['project-dir']);

  if (argv.product) {
    logger.warn(
      `The --product option is deprecated. It still picks the product package; without it, the preview uses the package listed in package.json, or ${PRODUCT_PACKAGES.framework} by default.\n`
    );
  }

  const product = argv.product || tryGetProductFromPackageJson(projectDir);

  if (!isValidProduct(product)) {
    logger.info(`Invalid product ${product}.`);
    throw new Error(`Project preview launch failed.`);
  }

  const productName = PRODUCT_NAMES[product];
  // Framework 1.x runs only on Node.js, so on Bun (the standalone binary) the preview keeps
  // the classic Framework 0.x.
  const packageName =
    product === 'framework' && process.versions.bun
      ? `${FRAMEWORK_PACKAGE}@0`
      : PRODUCT_PACKAGES[product];

  logger.info(`\nLaunching preview of ${productName} ${plan}.\n\n`);
  const { command, args, env, shell } = getPackageRunner(packageName);

  const child = spawn(
    command,
    [
      ...args,
      'preview',
      `--plan=${plan}`,
      `--port=${port || 4000}`,
      // The Windows spawn goes through a shell, where a path with spaces needs quotes.
      `--project-dir=${shell ? `"${projectDir}"` : projectDir}`,
    ],
    {
      stdio: 'inherit',
      cwd: projectDir,
      env,
      shell,
    }
  );

  child.on('error', (error) => {
    logger.info(`Project preview launch failed: ${error.message}`);
    throw new Error(`Project preview launch failed.`);
  });
};

/**
 * The absolute project directory. `npx` inside an npm workspace starts the command in the
 * workspace package and leaves the directory it was run from in `INIT_CWD`.
 */
const resolveProjectDir = (projectDir: string): string => {
  const cwd = process.cwd();
  const initCwd = process.env.INIT_CWD;

  // Only compare cwd and INIT_CWD for `npx`
  if (process.env.npm_command === 'exec' && initCwd) {
    const relativeInitCwd = path.relative(cwd, initCwd);
    const isInsideCwd =
      relativeInitCwd !== '..' &&
      !relativeInitCwd.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativeInitCwd);
    if (relativeInitCwd && isInsideCwd) {
      return path.resolve(initCwd, projectDir);
    }
  }

  return path.resolve(cwd, projectDir);
};

const isValidProduct = (product: string | undefined): product is Product => {
  if (!product) {
    return false;
  }

  return !!PRODUCT_NAMES[product as Product];
};

/** The product package listed in the project's package.json, or the framework when none is. */
const tryGetProductFromPackageJson = (projectDir: string): Product => {
  const packageJsonPath = path.join(projectDir, 'package.json');

  if (existsSync(packageJsonPath)) {
    try {
      const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
      const packageJsonDeps = packageJson.dependencies || {};

      for (const [product, packageName] of Object.entries(PRODUCT_PACKAGES)) {
        if (packageJsonDeps[packageName]) {
          logger.info(`\n${packageName} detected in project's 'package.json'`);
          return product as Product;
        }
      }
    } catch (error) {
      logger.info(
        `Invalid 'package.json': ${packageJsonPath}. Using ${PRODUCT_PACKAGES.framework}.`
      );
    }
  }

  return 'framework';
};
