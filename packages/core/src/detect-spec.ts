import type { SpecMajorVersion, SpecVersion } from './oas-types.js';
import type { SourceDescription } from './typings/arazzo.js';
import { VERSION_PATTERN } from './typings/overlay.js';
import { isPlainObject } from './utils/is-plain-object.js';

export function getMajorSpecVersion(version: SpecVersion): SpecMajorVersion {
  if (version.startsWith('oas3')) {
    return 'oas3';
  } else if (version === 'oas2') {
    return 'oas2';
  } else if (version === 'async2') {
    return 'async2';
  } else if (version === 'async3') {
    return 'async3';
  } else if (version === 'arazzo1' || version === 'arazzo1_1') {
    return 'arazzo1';
  } else if (version === 'overlay1') {
    return 'overlay1';
  } else if (version === 'openrpc1') {
    return 'openrpc1';
  } else if (version === 'graphql') {
    return 'graphql';
  } else {
    return 'oas3';
  }
}

// The `type` of an Arazzo source description that points to a document of the given version.
export function getSourceDescriptionType(version: SpecVersion): SourceDescription['type'] {
  switch (getMajorSpecVersion(version)) {
    case 'oas2':
    case 'oas3':
      return 'openapi';
    case 'async2':
    case 'async3':
      return 'asyncapi';
    case 'arazzo1':
      return 'arazzo';
    default:
      return undefined;
  }
}

export function detectSpec(root: unknown): SpecVersion {
  if (!isPlainObject(root)) {
    throw new Error(`Document must be JSON object, got ${typeof root}`);
  }

  if (typeof root.openrpc === 'string' && root.openrpc.startsWith('1.')) {
    return 'openrpc1';
  }

  if (root.openapi && typeof root.openapi !== 'string') {
    throw new Error(`Invalid OpenAPI version: should be a string but got "${typeof root.openapi}"`);
  }

  if (typeof root.openapi === 'string' && root.openapi.startsWith('3.0.')) {
    return 'oas3_0';
  }

  if (typeof root.openapi === 'string' && root.openapi.startsWith('3.1.')) {
    return 'oas3_1';
  }

  if (typeof root.openapi === 'string' && root.openapi.startsWith('3.2.')) {
    return 'oas3_2';
  }

  if (root.swagger && root.swagger === '2.0') {
    return 'oas2';
  }

  if (root.openapi || root.swagger) {
    throw new Error(`Unsupported OpenAPI version: ${root.openapi || root.swagger}`);
  }

  if (typeof root.asyncapi === 'string' && root.asyncapi.startsWith('2.')) {
    return 'async2';
  }

  if (typeof root.asyncapi === 'string' && root.asyncapi.startsWith('3.')) {
    return 'async3';
  }

  if (root.asyncapi) {
    throw new Error(`Unsupported AsyncAPI version: ${root.asyncapi}`);
  }

  if (typeof root.arazzo === 'string' && root.arazzo.startsWith('1.0.')) {
    return 'arazzo1';
  }

  if (typeof root.arazzo === 'string' && root.arazzo.startsWith('1.1.')) {
    return 'arazzo1_1';
  }

  if (root.arazzo) {
    throw new Error(`Unsupported Arazzo version: ${root.arazzo}`);
  }

  if (typeof root.overlay === 'string' && VERSION_PATTERN.test(root.overlay)) {
    return 'overlay1';
  }

  throw new Error(`Unsupported specification`);
}
