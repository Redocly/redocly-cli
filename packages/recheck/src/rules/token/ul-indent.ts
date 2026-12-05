import { filterByTypes } from "../../parser/index.js";
// Ported from markdownlint's lib/md007.mjs
// (https://github.com/DavidAnson/markdownlint, MIT © David Anson).
import type { MarkdocPair } from "../../parser/markdoc/pairing.js";
import type { Token } from "../../parser/types.js";
import type { TokenRule } from "../types.js";
import { getParentOfType } from "./helpers.js";

const unorderedListTypes = [
  "blockQuotePrefix",
  "listItemPrefix",
  "listUnordered",
];
const unorderedParentTypes = ["blockQuote", "listOrdered", "listUnordered"];

/** The innermost Markdoc tag pair whose body contains the token, or null outside tags. */
function getInnermostPair(
  pairs: readonly MarkdocPair[],
  token: Token
): MarkdocPair | null {
  let innermost: MarkdocPair | null = null;
  for (const pair of pairs) {
    if (
      pair.open.endLine >= token.startLine ||
      pair.close.startLine <= token.startLine
    )
      continue;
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

export const ulIndent: TokenRule = {
  name: "ul-indent",
  tags: ["bullet", "ul", "indentation", "markdoc"],
  fixable: true,
  defaults: {
    message: "Unordered list indentation",
    indent: 2,
    startIndented: false,
    startIndent: 2,
  },
  check(ctx) {
    const indent = Number(ctx.config.indent ?? 2);
    const startIndented = !!ctx.config.startIndented;
    const startIndent = Number(ctx.config.startIndent ?? indent);
    const unorderedLists = new Map<
      Token,
      { nesting: number; topList?: Token }
    >();
    const topListIndents = new Map<Token, number>();
    const markdocPairs = ctx.markdoc
      ? [...ctx.markdoc.pairing.pairs, ...ctx.markdoc.pairing.crossed]
      : [];
    let lastBlockQuotePrefix: Token | null = null;

    for (const token of filterByTypes(ctx.tree, unorderedListTypes)) {
      const { parent, startColumn, startLine, type } = token;
      if (type === "blockQuotePrefix") {
        lastBlockQuotePrefix = token;
      } else if (type === "listUnordered") {
        let pair = getInnermostPair(markdocPairs, token);
        let nesting = 0;
        let topList = token;
        let current: Token | null = token;
        for (;;) {
          current = getParentOfType(current, unorderedParentTypes);
          if (!current) break;
          const inTagBody =
            pair !== null && current.startLine > pair.open.endLine;
          if (current.type === "listUnordered") {
            // The top-level list's indent already includes the lists around the tag.
            if (!pair || inTagBody) {
              nesting++;
              topList = current;
            }
            continue;
          } else if (current.type === "listOrdered") {
            nesting = -1;
          } else if (inTagBody) {
            // A blockquote in the tag body: the list is measured from its prefix.
            pair = null;
          }
          break;
        }
        if (nesting >= 0) {
          // In a Markdoc tag body, the list is measured from the top-level list itself,
          // which already lines up with the body (and the lists, quotes and footnotes around the tag).
          unorderedLists.set(token, {
            nesting,
            topList: pair ? topList : undefined,
          });
        }
      } else {
        // listItemPrefix
        const list = parent ? unorderedLists.get(parent) : undefined;
        if (list) {
          const blockQuoteAdjustment =
            lastBlockQuotePrefix?.endLine === startLine
              ? lastBlockQuotePrefix.endColumn - 1
              : 0;
          const actualIndent = startColumn - 1 - blockQuoteAdjustment;
          let baseIndent: number;
          if (list.topList) {
            // The first item of the top-level list sets the base, measured like any item.
            baseIndent = topListIndents.get(list.topList) ?? actualIndent;
            topListIndents.set(list.topList, baseIndent);
          } else {
            baseIndent =
              (getParentOfType(token, ["gfmFootnoteDefinition"]) ? 4 : 0) +
              (startIndented ? startIndent : 0);
          }
          const expectedIndent = baseIndent + list.nesting * indent;

          if (expectedIndent !== actualIndent) {
            ctx.onError({
              line: startLine,
              column: 1,
              detail: `Expected: ${expectedIndent}; Actual: ${actualIndent}`,
              fixInfo: {
                lineNumber: startLine,
                editColumn: startColumn - actualIndent,
                deleteCount: Math.max(actualIndent - expectedIndent, 0),
                insertText: "".padEnd(
                  Math.max(expectedIndent - actualIndent, 0)
                ),
              },
            });
          }
        }
      }
    }
  },
};
