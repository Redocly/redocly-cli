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
 * The indentation of a Markdoc tag body, taken from its first content token, and the
 * line of that token. A tag body can be indented, and lists in it line up with that
 * content, not column 0.
 */
function getBody(
  tree: TokenTree,
  blockQuoteWidths: Map<number, number>,
  pair: MarkdocPair
): { indent: number; line: number } {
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
    ? {
        indent: firstContent.startColumn - 1 - (blockQuoteWidths.get(firstContent.startLine) ?? 0),
        line: firstContent.startLine,
      }
    : { indent: 0, line: 0 };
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
    const unorderedLists = new Map<Token, { nesting: number; baseIndent: number }>();
    const bodyByPair = new Map<MarkdocPair, { indent: number; line: number }>();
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
        let pair = getInnermostPair(markdocPairs, token);
        let nesting = 0;
        let topList = token;
        let current: Token | null = token;
        for (;;) {
          current = getParentOfType(current, unorderedParentTypes);
          if (!current) break;
          const inTagBody = pair !== null && current.startLine > pair.open.endLine;
          if (current.type === 'listUnordered') {
            // The tag body indent already includes the lists around the tag.
            if (!pair || inTagBody) {
              nesting++;
              topList = current;
            }
            continue;
          } else if (current.type === 'listOrdered') {
            nesting = -1;
          } else if (inTagBody) {
            // A blockquote in the tag body: the list is measured from its prefix.
            pair = null;
          }
          break;
        }
        if (nesting >= 0) {
          // A tag body indent already includes a footnote around the tag.
          const footnote = getParentOfType(token, ['gfmFootnoteDefinition']);
          let baseIndent = footnote && (!pair || footnote.startLine > pair.open.endLine) ? 4 : 0;
          let startOffset = startIndented ? startIndent : 0;
          if (pair) {
            blockQuoteWidths ??= getBlockQuoteWidths(ctx.tree);
            let body = bodyByPair.get(pair);
            if (body === undefined) {
              body = getBody(ctx.tree, blockQuoteWidths, pair);
              bodyByPair.set(pair, body);
            }
            baseIndent += body.indent;
            // A body that starts with the list takes its indent from the list itself.
            if (body.line === topList.startLine) startOffset = 0;
          }
          unorderedLists.set(token, { nesting, baseIndent: baseIndent + startOffset });
        }
      } else {
        // listItemPrefix
        const list = parent ? unorderedLists.get(parent) : undefined;
        if (list) {
          const expectedIndent = list.baseIndent + list.nesting * indent;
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
