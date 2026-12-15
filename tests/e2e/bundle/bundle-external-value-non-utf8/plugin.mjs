export default function plugin() {
  return {
    id: 'plugin',
    decorators: {
      oas3: {
        'resolve-external-value': () => ({
          Example: {
            leave(example, ctx) {
              if (example.externalValue !== undefined) {
                example['x-resolved'] =
                  ctx.resolve({ $ref: example.externalValue }).node !== undefined;
              }
            },
          },
        }),
      },
    },
  };
}
