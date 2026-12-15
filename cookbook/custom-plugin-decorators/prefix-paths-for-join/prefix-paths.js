const PrefixPathsAndOperationIds = ({ prefix }) => {
  if (!prefix) {
    throw new Error(
      'The prefix-paths/paths-and-operation-ids decorator requires the prefix option.'
    );
  }
  const prefixOperationId = (operationId) =>
    prefix + operationId.charAt(0).toUpperCase() + operationId.slice(1);

  return {
    Server: {
      enter(server) {
        if (server.url?.endsWith(`/${prefix}`)) {
          server.url = server.url.slice(0, -`/${prefix}`.length);
        }
      },
    },
    Paths: {
      leave(paths) {
        for (const [path, pathItem] of Object.entries(paths)) {
          delete paths[path];
          paths[`/${prefix}${path}`] = pathItem;
        }
      },
    },
    Operation: {
      enter(operation) {
        if (operation.operationId) {
          operation.operationId = prefixOperationId(operation.operationId);
        }
      },
    },
    Link: {
      enter(link) {
        if (link.operationId) {
          link.operationId = prefixOperationId(link.operationId);
        }
      },
    },
  };
};

export default function plugin() {
  return {
    id: 'prefix-paths',
    decorators: {
      oas3: {
        'paths-and-operation-ids': PrefixPathsAndOperationIds,
      },
    },
  };
}
