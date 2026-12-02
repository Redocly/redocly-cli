import { filterByTypes } from '../../parser/index.js';
// Ported from markdownlint's lib/md007.mjs
// (https://github.com/DavidAnson/markdownlint, MIT © David Anson).
import type { MarkdocPair } from '../../parser/markdoc/pairing.js';
import type { Token, TokenTree } from '../../parser/types.js';
import type { TokenRule } from '../types.js';
import { getParentOfType, nonContentTokens } from './helpers.js';

const unorderedListTypes = ['blockQuotePrefix', 'listItemPrefix', 'listUnordered'];
const unorderedParentTypes = ['blockQuote', 'listOrdered', 'listUnordered'];

/** The width of the blockquote prefix on each line, which is not content indentation. */
function getBlockQuoteWidths(tree: TokenTree): Map<number, number> {
  const widths = new Map<number, number>();
  for (const token of tree.flat) {
    if (token.type !== 'blockQuotePrefix') continue;
    widths.set(token.endLine, Math.max(widths.get(token.endLine) ?? 0, token.endColumn - 1));
  }
  return widths;
}

/** The innermost Markdoc tag pair whose body contains the token, or null outside tags. */
function getInnermostPair(pairs: readonly MarkdocPair[], token: Token): MarkdocPair | null {
  let innermost: MarkdocPair | null = null;
  for (const pair of pairs) {
    if (pair.open.endLine >= token.startLine || pair.close.startLine <= token.startLine) continue;
    if (
      !innermost ||
      pair.open.startLine > innermost.open.startLine ||
      (pair.open.startLine === innermost.open.startLine &&
        pair.open.startColumn > innermost.open.startColumn)
    ) {
      innermost = pair;
    }
  }
  return innermost;
}

/**
 * The indentation of a Markdoc tag body, taken from its first content token. A tag
 * body can be indented, and lists in it line up with that content, not column 0.
 */
function getBodyIndent(
  tree: TokenTree,
  blockQuoteWidths: Map<number, number>,
  pair: MarkdocPair
): number {
  let firstContent: Token | null = null;
  for (const token of tree.flat) {
    if (
      token.inHtmlFlow ||
      token.startLine <= pair.open.endLine ||
      token.startLine >= pair.close.startLine ||
      token.type === 'blockQuote' ||
      nonContentTokens.has(token.type)
    ) {
      continue;
    }
    if (
      !firstContent ||
      token.startLine < firstContent.startLine ||
      (token.startLine === firstContent.startLine && token.startColumn < firstContent.startColumn)
    ) {
      firstContent = token;
    }
  }
  return firstContent
    ? firstContent.startColumn - 1 - (blockQuoteWidths.get(firstContent.startLine) ?? 0)
    : 0;
}

export const ulIndent: TokenRule = {
  name: 'ul-indent',
  tags: ['bullet', 'ul', 'indentation', 'markdoc'],
  fixable: true,
  defaults: {
    message: 'Unordered list indentation',
    indent: 2,
    startIndented: false,
    startIndent: 2,
  },
  check(ctx) {
    const indent = Number(ctx.config.indent ?? 2);
    const startIndented = !!ctx.config.startIndented;
    const startIndent = Number(ctx.config.startIndent ?? indent);
    const unorderedListNesting = new Map<Token, number>();
    const unorderedListBaseIndent = new Map<Token, number>();
    const bodyIndentByPair = new Map<MarkdocPair, number>();
    const markdocPairs = ctx.markdoc
      ? [...ctx.markdoc.pairing.pairs, ...ctx.markdoc.pairing.crossed]
      : [];
    let blockQuoteWidths: Map<number, number> | null = null;
    let lastBlockQuotePrefix: Token | null = null;

    for (const token of filterByTypes(ctx.tree, unorderedListTypes)) {
      const { parent, startColumn, startLine, type } = token;
      if (type === 'blockQuotePrefix') {
        lastBlockQuotePrefix = token;
      } else if (type === 'listUnordered') {
        let nesting = 0;
        let current: Token | null = token;
        for (;;) {
          current = getParentOfType(current, unorderedParentTypes);
          if (!current) break;
          if (current.type === 'listUnordered') {
            nesting++;
            continue;
          } else if (current.type === 'listOrdered') {
            nesting = -1;
          }
          break;
        }
        if (nesting >= 0) {
          unorderedListNesting.set(token, nesting);
          const pair = getInnermostPair(markdocPairs, token);
          if (pair) {
            blockQuoteWidths ??= getBlockQuoteWidths(ctx.tree);
            let bodyIndent = bodyIndentByPair.get(pair);
            if (bodyIndent === undefined) {
              bodyIndent = getBodyIndent(ctx.tree, blockQuoteWidths, pair);
              bodyIndentByPair.set(pair, bodyIndent);
            }
            unorderedListBaseIndent.set(token, bodyIndent);
          }
        }
      } else {
        // listItemPrefix
        const nesting = parent ? unorderedListNesting.get(parent) : undefined;
        if (nesting !== undefined) {
          const baseIndent =
            (getParentOfType(token, ['gfmFootnoteDefinition']) ? 4 : 0) +
            (parent ? (unorderedListBaseIndent.get(parent) ?? 0) : 0);
          const expectedIndent = baseIndent + (startIndented ? startIndent : 0) + nesting * indent;
          const blockQuoteAdjustment =
            lastBlockQuotePrefix?.endLine === startLine ? lastBlockQuotePrefix.endColumn - 1 : 0;
          const actualIndent = startColumn - 1 - blockQuoteAdjustment;

          if (expectedIndent !== actualIndent) {
            ctx.onError({
              line: startLine,
              column: 1,
              detail: `Expected: ${expectedIndent}; Actual: ${actualIndent}`,
              fixInfo: {
                lineNumber: startLine,
                editColumn: startColumn - actualIndent,
                deleteCount: Math.max(actualIndent - expectedIndent, 0),
                insertText: ''.padEnd(Math.max(expectedIndent - actualIndent, 0)),
              },
            });
          }
        }
      }
    }
  },
};
