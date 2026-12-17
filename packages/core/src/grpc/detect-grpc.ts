import { hasFileExtension } from '../utils/has-file-extension.js';

export function isProtoRef(ref: string): boolean {
  return hasFileExtension(ref, ['.proto']);
}
