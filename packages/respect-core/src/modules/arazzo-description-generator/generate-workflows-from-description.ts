import {
  escapePointerFragment,
  type Oas3SecurityScheme,
  type Oas3SecurityRequirement,
  type Oas3PathItem,
  type Oas3_1Schema,
  type Oas3Operation,
  type ArazzoDefinition,
  type ExtendedOperation,
} from '@redocly/openapi-core';

import { type OperationMethod, type Workflow, type Step } from '../../types.js';
import { sortMethods } from '../../utils/sort.js';
import { generateStepSecurity } from './generate-step-security.js';
import { generateWorkflowSecurityInputs } from './generate-workflow-security-inputs.js';

type HttpMethod = Lowercase<ExtendedOperation['method']>;

export type WorkflowsFromDescriptionInput = {
  descriptionPaths: {
    [name: string]: Oas3PathItem<Oas3_1Schema> & {
      connect?: Oas3Operation<Oas3_1Schema>;
    };
  };
  sourceDescriptionName: string;
  rootSecurity: Oas3SecurityRequirement[];
  inputsComponents: NonNullable<ArazzoDefinition['components']>;
  securitySchemes: Record<string, Oas3SecurityScheme>;
};

export function generateWorkflowsFromDescription({
  descriptionPaths,
  sourceDescriptionName,
  rootSecurity,
  inputsComponents,
  securitySchemes,
}: WorkflowsFromDescriptionInput): Workflow[] {
  const workflows = [] as Workflow[];

  for (const pathItemKey in descriptionPaths) {
    for (const pathItemObjectKey of Object.keys(descriptionPaths[pathItemKey]).sort(sortMethods)) {
      const methodToCheck = pathItemObjectKey.toLocaleLowerCase() as HttpMethod;

      if (
        [
          'get',
          'post',
          'put',
          'delete',
          'patch',
          'head',
          'options',
          'trace',
          'connect',
          'query',
        ].includes(methodToCheck.toLocaleLowerCase())
      ) {
        const method = methodToCheck as OperationMethod;
        const pathKey = pathItemKey
          .replace(/^\/|\/$/g, '')
          .split('/')
          .join('-');

        const operation = descriptionPaths[pathItemKey][methodToCheck.toLowerCase() as HttpMethod];
        const operationSecurity = operation?.security || undefined;
        const operationId = generateOperationId(sourceDescriptionName, operation?.operationId);
        const operationPath = !operationId
          ? generateOperationPath(sourceDescriptionName, pathItemKey, method)
          : undefined;
        const workflowSecurityInputs = generateWorkflowSecurityInputs(
          inputsComponents,
          operationSecurity || rootSecurity || []
        );
        const stepSecurity = generateStepSecurity(
          inputsComponents,
          operationSecurity || rootSecurity || [],
          securitySchemes
        );

        workflows.push({
          workflowId: pathKey ? `${method}-${pathKey}-workflow` : `${method}-workflow`,
          ...(workflowSecurityInputs && { inputs: workflowSecurityInputs }),
          ...(stepSecurity.parameters.length && {
            parameters: stepSecurity.parameters,
          }),
          steps: [
            {
              stepId: pathKey ? `${method}-${pathKey}-step` : `${method}-step`,
              ...(operationId ? { operationId } : { operationPath }),
              ...(stepSecurity.xSecurity.length && { 'x-security': stepSecurity.xSecurity }),
              ...generateParametersWithSuccessCriteria(
                descriptionPaths[pathItemKey][methodToCheck.toLowerCase() as HttpMethod]?.responses
              ),
            } as Step,
          ],
        } as Workflow);
      }
    }
  }

  return workflows;
}

function generateParametersWithSuccessCriteria(
  responses: any
): [] | { successCriteria: { condition: string }[] } {
  const responseCodesFromDescription = Object.keys(responses || {});

  if (!responseCodesFromDescription.length) {
    return [];
  }

  const firstResponseCode = responseCodesFromDescription?.[0];
  return { successCriteria: [{ condition: `$statusCode == ${firstResponseCode}` }] };
}

function generateOperationId(sourceDescriptionName: string, operationId?: string) {
  if (!operationId) {
    return undefined;
  }

  return `$sourceDescriptions.${sourceDescriptionName}.${operationId}`;
}

function generateOperationPath(
  sourceDescriptionName: string,
  path: string,
  method: OperationMethod
) {
  return `{$sourceDescriptions.${sourceDescriptionName}.url}#/paths/${escapePointerFragment(path)}/${method}`;
}
