import {
  buildASTSchema,
  GraphQLError,
  parse,
  Source as GraphqlSource,
  type DocumentNode,
  validateSchema,
  visitInParallel,
  visit,
} from 'graphql';

import type { Config, InitializedRule } from '../config/index.js';
import { initRules } from '../config/rules.js';
import type { GraphqlRuleSet } from '../oas-types.js';
import type { Document, Source } from '../resolve.js';
import type { NormalizedProblem } from '../walk.js';
import { type GraphqlVisitor, toAstVisitor } from './visitor.js';

export function lintGraphqlDocument(opts: {
  document: Document;
  config: Config;
}): NormalizedProblem[] {
  const { document, config } = opts;
  const source = document.source;

  if (source.body.trim() === '') {
    return [
      {
        ruleId: 'struct',
        severity: 'error',
        message: 'The GraphQL document is empty. Expected at least one type definition.',
        suggest: [],
        location: [{ source, pointer: undefined, start: { line: 1, col: 1 } }],
      },
    ];
  }

  let ast: DocumentNode;
  try {
    ast = parse(new GraphqlSource(source.body, source.absoluteRef));
  } catch (e) {
    if (e instanceof GraphQLError) {
      return [syntaxErrorToProblem(e, source)];
    }
    throw e;
  }
  const ruleSets = (config.getRulesForSpecVersion('graphql') ?? []) as GraphqlRuleSet[];
  const rules = initRules(ruleSets, config, 'rules', 'graphql') as InitializedGraphqlRule[];
  const problems = runGraphqlRules({ ast, source, config, rules });
  return problems.map((problem) => config.addProblemToIgnore(problem));
}

function syntaxErrorToProblem(error: GraphQLError, source: Source): NormalizedProblem {
  const loc = error.locations?.[0];
  return {
    ruleId: 'struct',
    severity: 'error',
    message: error.message,
    suggest: [],
    location: [
      {
        source,
        pointer: undefined,
        start: loc ? { line: loc.line, col: loc.column } : { line: 1, col: 1 },
      },
    ],
  };
}

type InitializedGraphqlRule = InitializedRule & {
  visitor: GraphqlVisitor;
  message?: string;
};

function runGraphqlRules(opts: {
  ast: DocumentNode;
  source: Source;
  config?: Config;
  rules: InitializedGraphqlRule[];
}): NormalizedProblem[] {
  const { ast, source, config, rules } = opts;
  const problems: NormalizedProblem[] = [];

  const astVisitors = rules.map(({ ruleId, severity, message, visitor }) =>
    toAstVisitor(visitor, {
      ruleId,
      severity,
      message,
      source,
      config,
      getSchemaErrors: () => getSchemaErrors(ast),
      problems,
    })
  );

  if (astVisitors.length > 0) {
    visit(ast, visitInParallel(astVisitors));
  }

  return problems;
}

// Rules get the schema errors in their context instead of importing graphql, because the rules
// load with every command and graphql loads only with this module.
function getSchemaErrors(ast: DocumentNode): readonly GraphQLError[] {
  try {
    return validateSchema(buildASTSchema(ast, { assumeValidSDL: false }));
  } catch (error) {
    if (error instanceof GraphQLError) {
      return [error];
    }
    if (error instanceof Error) {
      // buildASTSchema aggregates SDL validation errors into a single Error.
      return [new GraphQLError(error.message)];
    }
    throw error;
  }
}
