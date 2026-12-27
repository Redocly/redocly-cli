import packageJson from '../../package.json' with { type: 'json' };

export const { version, name, engines } = packageJson;
export const redocVersion = packageJson.devDependencies.redoc;
export const bundledSkills = packageJson.redocly.bundledSkills;
export const skillFileExtensions = packageJson.redocly.skillFileExtensions;
