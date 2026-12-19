import {
  isRef,
  dequal,
  logger,
  keysOf,
  type Referenced,
  type Oas3Operation,
  type Oas3PathItem,
  type Oas3Server,
  type Oas3Parameter,
  HandledError,
} from '@redocly/openapi-core';

import { OPENAPI3_METHOD_NAMES } from '../../split/oas/constants.js';
import { type Oas3Method } from '../../split/types.js';
import type { AnyOas3Definition, JoinDocumentContext } from '../types.js';
import { addPrefix } from './add-prefix.js';
import { addSecurityPrefix } from './add-security-prefix.js';
import { formatTags } from './format-tags.js';
import { populateTags } from './populate-tags.js';

// oxlint-disable-next-line sonarjs/cognitive-complexity
export function collectPaths({
  joinedDef,
  withoutXTagGroups,
  openapi,
  context,
  serversAreTheSame,
}: {
  joinedDef: any;
  withoutXTagGroups: boolean | undefined;
  openapi: AnyOas3Definition;
  context: JoinDocumentContext;
  serversAreTheSame: boolean;
}) {
  const {
    apiFilename,
    apiTitle,
    api,
    potentialConflicts,
    tagsPrefix,
    componentsPrefix,
    oasVersion,
  } = context;
  const { paths, servers: rootServers } = openapi;
  const operationsSet = new Set(OPENAPI3_METHOD_NAMES);
  if (paths) {
    if (!joinedDef.hasOwnProperty('paths')) {
      joinedDef['paths'] = {};
    }

    for (const path of keysOf(paths)) {
      if (!joinedDef.paths.hasOwnProperty(path)) {
        joinedDef.paths[path] = {};
      }
      if (!potentialConflicts.paths.hasOwnProperty(path)) {
        potentialConflicts.paths[path] = {};
      }

      const pathItem = paths[path] as Oas3PathItem;
      const servers = serversAreTheSame ? pathItem.servers : pathItem.servers || rootServers || [];
      if (servers) {
        collectPathServers(servers, path);
      }

      for (const field of keysOf(pathItem)) {
        if (operationsSet.has(field as Oas3Method)) {
          collectPathOperation(pathItem[field as Oas3Method], path, field, joinedDef.paths[path]);
        }
        if (field === 'additionalOperations') {
          for (const [name, operation] of Object.entries(pathItem.additionalOperations ?? {})) {
            joinedDef.paths[path].additionalOperations ??= {};
            collectPathOperation(
              operation as Oas3Operation,
              path,
              name,
              joinedDef.paths[path].additionalOperations
            );
          }
        }
        if (field === 'parameters') {
          collectPathParameters(pathItem, path);
        }
        if (typeof pathItem[field] === 'string' || field.startsWith('x-')) {
          collectPathStringFields(pathItem, path, field);
        }
      }
    }
  }

  function collectPathStringFields(
    pathItem: Oas3PathItem,
    path: string | number,
    field: keyof Oas3PathItem
  ) {
    const fieldValue = pathItem[field];
    if (
      joinedDef.paths[path].hasOwnProperty(field) &&
      !dequal(joinedDef.paths[path][field], fieldValue)
    ) {
      logger.warn(`warning: different ${field} values in ${path}\n`);
      return;
    }
    joinedDef.paths[path][field] = fieldValue;
  }

  function collectPathServers(servers: Oas3Server[], path: string | number) {
    if (!servers) {
      return;
    }

    if (!joinedDef.paths[path].hasOwnProperty('servers')) {
      joinedDef.paths[path].servers = [];
    }

    for (const server of servers) {
      let isFoundServer = false;
      for (const pathServer of joinedDef.paths[path].servers) {
        if (pathServer.url === server.url) {
          if (!isServersEqual(pathServer, server)) {
            throw new HandledError(`Different server values for (${server.url}) in ${path}.`);
          }
          isFoundServer = true;
        }
      }

      if (!isFoundServer) {
        joinedDef.paths[path].servers.push(server);
      }
    }
  }

  function collectPathParameters(pathItem: Oas3PathItem, path: string | number) {
    if (!pathItem.parameters) {
      return;
    }
    if (!joinedDef.paths[path].hasOwnProperty('parameters')) {
      joinedDef.paths[path].parameters = [];
    }

    for (const parameter of pathItem.parameters as Referenced<Oas3Parameter>[]) {
      let isFoundParameter = false;

      for (const pathParameter of joinedDef.paths[path].parameters as Referenced<Oas3Parameter>[]) {
        // Compare $ref only if both are reference objects
        if (isRef(pathParameter) && isRef(parameter)) {
          if (pathParameter['$ref'] === parameter['$ref']) {
            isFoundParameter = true;
          }
        }
        // Compare properties only if both are reference objects
        if (!isRef(pathParameter) && !isRef(parameter)) {
          if (pathParameter.name === parameter.name && pathParameter.in === parameter.in) {
            if (!dequal(pathParameter.schema, parameter.schema)) {
              throw new HandledError(
                `Different parameter schemas for (${parameter.name}) in ${path}.`
              );
            }
            isFoundParameter = true;
          }
        }
      }

      if (!isFoundParameter) {
        joinedDef.paths[path].parameters.push(parameter);
      }
    }
  }

  function collectPathOperation(
    pathOperation: Oas3Operation | undefined,
    path: string | number,
    operation: string,
    joinedOperations: Record<string, Oas3Operation>
  ) {
    if (!pathOperation) {
      return;
    }

    joinedOperations[operation] = pathOperation;
    potentialConflicts.paths[path][operation] = [
      ...(potentialConflicts.paths[path][operation] || []),
      api,
    ];

    const { operationId } = pathOperation;

    if (operationId) {
      if (!potentialConflicts.paths.hasOwnProperty('operationIds')) {
        potentialConflicts.paths['operationIds'] = {};
      }
      potentialConflicts.paths.operationIds[operationId] = [
        ...(potentialConflicts.paths.operationIds[operationId] || []),
        api,
      ];
    }

    const { tags, security } = pathOperation;

    if (tags) {
      pathOperation.tags = tags.map((tag: string) => addPrefix(tag, tagsPrefix));
      populateTags({
        joinedDef,
        withoutXTagGroups,
        context: {
          api,
          apiFilename,
          apiTitle,
          tags: formatTags(tags),
          potentialConflicts,
          tagsPrefix,
          componentsPrefix,
          oasVersion,
        },
      });
    } else {
      pathOperation['tags'] = [addPrefix('other', tagsPrefix || apiFilename)];
      populateTags({
        joinedDef,
        withoutXTagGroups,
        context: {
          api,
          apiFilename,
          apiTitle,
          tags: formatTags(['other']),
          potentialConflicts,
          tagsPrefix: tagsPrefix || apiFilename,
          componentsPrefix,
          oasVersion,
        },
      });
    }
    if (!security && openapi.hasOwnProperty('security')) {
      pathOperation['security'] = addSecurityPrefix(openapi.security, componentsPrefix!);
    } else if (pathOperation.security) {
      pathOperation.security = addSecurityPrefix(pathOperation.security, componentsPrefix!);
    }
  }
}

function isServersEqual(serverOne: Oas3Server, serverTwo: Oas3Server) {
  if (serverOne.description === serverTwo.description) {
    return dequal(serverOne.variables, serverTwo.variables);
  }

  return false;
}
