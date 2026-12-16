import { isAbsoluteUrl } from '../ref-utils.js';

export function isProtoRef(ref: string): boolean {
  return /\.proto$/i.test(isAbsoluteUrl(ref) && URL.canParse(ref) ? new URL(ref).pathname : ref);
}
