import type { Oas3Rule, Oas2Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

export const PathsKebabCase: Oas3Rule | Oas2Rule = () => {
  return {
    PathItem(_path: object, { report, key }: UserContext) {
      if (!(key as string).startsWith('/')) return;
      const segments = (key as string)
        .substr(1)
        .split('/')
        .filter((s) => s !== ''); // filter out empty segments
      if (!segments.every((segment) => /^{.+}$/.test(segment) || /^[a-z0-9-.]+$/.test(segment))) {
        report({
          message: `\`${key}\` does not use kebab-case.`,
          location: { reportOnKey: true },
          reference: 'https://redocly.com/docs/cli/rules/oas/paths-kebab-case',
        });
      }
    },
  };
};
