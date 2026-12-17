import { isPlainObject } from '@redocly/openapi-core';
import { red } from 'colorette';

import type {
  ReusableObject,
  TestContext,
  OnSuccessObject,
  OnFailureObject,
  Parameter,
} from '../../types.js';

type ComponentType<T extends ReusableObject> =
  T['reference'] extends `$components.successActions${string}`
    ? OnSuccessObject
    : T['reference'] extends `$components.failureActions${string}`
      ? OnFailureObject
      : T['reference'] extends `$components.parameters${string}`
        ? Parameter
        : never;

// A component name can contain dots, so everything after the component type is the name.
const COMPONENT_REFERENCE = /^\$components\.(parameters|failureActions|successActions)\.(.+)$/;

export function resolveReusableObjectReference<T extends ReusableObject>(
  reusableObject: T,
  ctx: TestContext
): ComponentType<T> {
  const { reference, value: valueOverride } = reusableObject;
  const componentReference = reference.match(COMPONENT_REFERENCE);

  if (!componentReference) {
    throw new Error(
      'Invalid reference: available components are $components.parameters, $components.failureActions, or $components.successActions'
    );
  }

  const [, componentType, componentName] = componentReference;
  const components = ctx.$components?.[componentType];

  if (
    !isPlainObject(components) ||
    !Object.prototype.hasOwnProperty.call(components, componentName)
  ) {
    const availableComponents = isPlainObject(components) ? Object.keys(components) : [];
    throw new Error(
      `Can't resolve ${red(reference)}: ${red(componentName)} is not defined in \`components.${componentType}\`.${
        availableComponents.length
          ? ` Available ${componentType}: ${availableComponents.join(', ')}.`
          : ''
      }`
    );
  }

  const component = components[componentName];

  if (isPlainObject(component) && 'value' in component && valueOverride) {
    return {
      ...component,
      value: valueOverride,
    } as ComponentType<T>;
  }

  return component as ComponentType<T>;
}
