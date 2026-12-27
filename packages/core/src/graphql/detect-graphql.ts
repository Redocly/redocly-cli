import { hasFileExtension } from '../utils/has-file-extension.js';

export const GRAPHQL_EXTENSIONS = ['.graphql', '.gql'];

export function isGraphqlRef(ref: string): boolean {
  return hasFileExtension(ref, GRAPHQL_EXTENSIONS);
}
