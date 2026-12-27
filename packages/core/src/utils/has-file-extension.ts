import { isAbsoluteUrl } from '../ref-utils.js';

export function hasFileExtension(ref: string, extensions: string[]): boolean {
  const candidates = [ref];
  if (isAbsoluteUrl(ref) && URL.canParse(ref)) {
    // The extension can be followed by a query, for example `schema.graphql?ref=main`.
    candidates.push(new URL(ref).pathname);
  }
  return candidates.some((candidate) =>
    extensions.some((extension) => candidate.toLowerCase().endsWith(extension))
  );
}
