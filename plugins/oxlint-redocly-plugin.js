/**
 * Custom oxlint rule: disallow 'typeof ... object' comparison,
 *
 * Rationale: `typeof x === 'object'` is true for `null` and arrays as well, and is
 * almost always a sign that a more precise check is wanted (e.g. an `isPlainObject`
 * helper, `Array.isArray`, an explicit `!= null` guard, or an `'in'` check).
 */

const TYPEOF_STRING = 'object';
const COMPARISON_OPS = new Set(['===', '==', '!==', '!=']);

function isTypeofExpression(node) {
  return node?.type === 'UnaryExpression' && node?.operator === 'typeof';
}

function isObjectStringLiteral(node) {
  if (node?.type === 'Literal') {
    return node.value === TYPEOF_STRING;
  }
  if (
    node?.type === 'TemplateLiteral' &&
    node?.expressions.length === 0 &&
    node?.quasis.length === 1
  ) {
    return node.quasis[0].value.cooked === TYPEOF_STRING;
  }
  return false;
}

const noTypeofObject = {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Disallow `typeof x === 'object'`; prefer a more precise check (isPlainObject helper, Array.isArray, != null guard, 'in' check).",
    },
    schema: [],
    messages: {
      noTypeofObject: "Avoid `typeof ... 'object'` comparison. Use `isPlainObject` helper instead.",
    },
  },
  create(context) {
    return {
      BinaryExpression(node) {
        if (!COMPARISON_OPS.has(node.operator)) return;
        const matches =
          (isTypeofExpression(node.left) && isObjectStringLiteral(node.right)) ||
          (isTypeofExpression(node.right) && isObjectStringLiteral(node.left));
        if (matches) {
          context.report({ node, messageId: 'noTypeofObject' });
        }
      },
    };
  },
};

/**
 * Custom oxlint rule: disallow `process.exit()`.
 *
 * Rationale: `process.exit()` stops the process immediately, so the code that runs
 * after the command, in `commandWrapper`, never runs. A thrown error lets that code
 * run, and `commandWrapper` sets the exit code.
 */
const noProcessExit = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow `process.exit()`; throw an error instead.',
    },
    schema: [],
    messages: {
      noProcessExit: 'Avoid `process.exit()`. Throw an error instead.',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === 'MemberExpression' &&
          callee.object.name === 'process' &&
          callee.property.name === 'exit'
        ) {
          context.report({ node, messageId: 'noProcessExit' });
        }
      },
    };
  },
};

/**
 * Custom oxlint rule: disallow `process.stdout.write()` and `process.stderr.write()`.
 *
 * Rationale: each method of the core `logger` has its stream and its color, and
 * works in a browser, so the output stays consistent.
 */
const OUTPUT_STREAMS = new Set(['stdout', 'stderr']);

const noStdoutStderrWrite = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow `process.stdout.write()` and `process.stderr.write()`; use the `logger` instead.',
    },
    schema: [],
    messages: {
      noStdoutStderrWrite:
        'Avoid a direct write to `stdout` or `stderr`. Use the core `logger` instead.',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === 'MemberExpression' &&
          callee.property.name === 'write' &&
          callee.object.type === 'MemberExpression' &&
          callee.object.object.name === 'process' &&
          OUTPUT_STREAMS.has(callee.object.property.name)
        ) {
          context.report({ node, messageId: 'noStdoutStderrWrite' });
        }
      },
    };
  },
};

const plugin = {
  meta: {
    name: 'oxlint-redocly-plugin',
  },
  rules: {
    'no-typeof-object': noTypeofObject,
    'no-process-exit': noProcessExit,
    'no-stdout-stderr-write': noStdoutStderrWrite,
  },
};

export default plugin;
