import { readFileAsStringSync, resolveRelativePath } from '../../utils/yaml-fs-helper.js';
import type { Oas3Decorator, Oas2Decorator } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

export const InfoDescriptionOverride: Oas3Decorator | Oas2Decorator = ({ filePath }) => {
  return {
    Info: {
      leave(info, { report, location, config }: UserContext) {
        if (!filePath)
          throw new Error(
            `Parameter "filePath" is not provided for "info-description-override" rule`
          );

        try {
          info.description = readFileAsStringSync(
            resolveRelativePath(filePath, config?.configPath)
          );
        } catch (e) {
          report({
            message: `Failed to read markdown override file for "info.description".\n${e instanceof Error ? e.message : String(e)}`,
            location: location.child('description'),
          });
        }
      },
    },
  };
};
