import type { Document, Oas3Server } from '@redocly/openapi-core';

import { collectApi } from './collect.js';
import type { ApiModel } from './model.js';
import { shapeOperations } from './operation.js';
import { assertSafeIdentifiers, sanitizeIdentifiers } from './sanitize-identifiers.js';
import { shapeNamedSchemas } from './schema.js';
import { shapeSecurityScheme } from './security.js';

/**
 * Build the model the generators read. The walk builds the schema models and collects the
 * nodes of the operations, the rest is shaped from them, and the names are made safe last.
 */
export async function buildApiModel(document: Document): Promise<ApiModel> {
  const collected = await collectApi(document);

  const servers = collected.servers.map((server) => ({
    url: server.url,
    description: server.description,
    variables: Object.entries(server.variables ?? {}).map(([name, variable]) => ({
      name,
      default: variable.default,
      description: variable.description,
    })),
  }));
  const schemas = shapeNamedSchemas(collected.namedSchemas, collected.schemaModels);
  const securitySchemes = [...collected.securitySchemes].flatMap(
    ([key, scheme]) => shapeSecurityScheme(key, scheme) ?? []
  );
  const operations = shapeOperations(collected, schemas, securitySchemes);

  const model: ApiModel = {
    title: collected.info?.title ?? 'Api',
    version: collected.info?.version ?? '0.0.0',
    description: collected.info?.description,
    serverUrl: resolveServerUrl(collected.servers[0]),
    servers,
    services: [{ name: 'Default', operations }],
    schemas,
    securitySchemes,
  };
  sanitizeIdentifiers(model);
  assertSafeIdentifiers(model);
  return model;
}

/** The URL of a server, with each `{variable}` replaced by its default. */
function resolveServerUrl(server: Oas3Server | undefined): string {
  if (!server) return '';
  return server.url.replace(
    /\{([^{}]+)\}/g,
    (template, variableName: string) => server.variables?.[variableName]?.default ?? template
  );
}
