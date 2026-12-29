// Math in a fenced block: a line of two or more `$`, the math, and a closing line with
// at least as many `$`. Adapted from micromark-extension-math (MIT © Titus Wormer);
// the license is in syntax.ts.
import { factorySpace } from 'micromark-factory-space';
import { markdownLineEnding } from 'micromark-util-character';
import { codes, constants, types } from 'micromark-util-symbol';
import type { Code, Construct, Effects, State, Tokenizer } from 'micromark-util-types';

const tokenizeMathFenced: Tokenizer = function (effects, ok, nok) {
  const self = this;
  const tail = self.events[self.events.length - 1];
  const initialSize =
    tail && tail[1].type === types.linePrefix ? tail[2].sliceSerialize(tail[1], true).length : 0;
  let sizeOpen = 0;

  return start;

  function start(code: Code): State | undefined {
    effects.enter('mathFlow');
    effects.enter('mathFlowFence');
    effects.enter('mathFlowFenceSequence');
    return sequenceOpen(code);
  }

  function sequenceOpen(code: Code): State | undefined {
    if (code === codes.dollarSign) {
      effects.consume(code);
      sizeOpen++;
      return sequenceOpen;
    }

    if (sizeOpen < 2) {
      return nok(code);
    }

    effects.exit('mathFlowFenceSequence');
    return factorySpace(effects, metaBefore, types.whitespace)(code);
  }

  function metaBefore(code: Code): State | undefined {
    if (code === codes.eof || markdownLineEnding(code)) {
      return metaAfter(code);
    }

    effects.enter('mathFlowFenceMeta');
    effects.enter(types.chunkString, { contentType: constants.contentTypeString });
    return meta(code);
  }

  function meta(code: Code): State | undefined {
    if (code === codes.eof || markdownLineEnding(code)) {
      effects.exit(types.chunkString);
      effects.exit('mathFlowFenceMeta');
      return metaAfter(code);
    }

    if (code === codes.dollarSign) {
      return nok(code);
    }

    effects.consume(code);
    return meta;
  }

  function metaAfter(code: Code): State | undefined {
    effects.exit('mathFlowFence');

    if (self.interrupt) {
      return ok(code);
    }

    return effects.attempt(nonLazyContinuation, beforeNonLazyContinuation, after)(code);
  }

  function beforeNonLazyContinuation(code: Code): State | undefined {
    return effects.attempt(
      { tokenize: tokenizeClosingFence, partial: true },
      after,
      contentStart
    )(code);
  }

  function contentStart(code: Code): State | undefined {
    return (
      initialSize
        ? factorySpace(effects, beforeContentChunk, types.linePrefix, initialSize + 1)
        : beforeContentChunk
    )(code);
  }

  function beforeContentChunk(code: Code): State | undefined {
    if (code === codes.eof) {
      return after(code);
    }

    if (markdownLineEnding(code)) {
      return effects.attempt(nonLazyContinuation, beforeNonLazyContinuation, after)(code);
    }

    effects.enter('mathFlowValue');
    return contentChunk(code);
  }

  function contentChunk(code: Code): State | undefined {
    if (code === codes.eof || markdownLineEnding(code)) {
      effects.exit('mathFlowValue');
      return beforeContentChunk(code);
    }

    effects.consume(code);
    return contentChunk;
  }

  function after(code: Code): State | undefined {
    effects.exit('mathFlow');
    return ok(code);
  }

  function tokenizeClosingFence(effects: Effects, ok: State, nok: State): State {
    let size = 0;

    return factorySpace(
      effects,
      beforeSequenceClose,
      types.linePrefix,
      self.parser.constructs.disable.null?.includes('codeIndented') ? undefined : constants.tabSize
    );

    function beforeSequenceClose(code: Code): State | undefined {
      effects.enter('mathFlowFence');
      effects.enter('mathFlowFenceSequence');
      return sequenceClose(code);
    }

    function sequenceClose(code: Code): State | undefined {
      if (code === codes.dollarSign) {
        size++;
        effects.consume(code);
        return sequenceClose;
      }

      if (size < sizeOpen) {
        return nok(code);
      }

      effects.exit('mathFlowFenceSequence');
      return factorySpace(effects, afterSequenceClose, types.whitespace)(code);
    }

    function afterSequenceClose(code: Code): State | undefined {
      if (code === codes.eof || markdownLineEnding(code)) {
        effects.exit('mathFlowFence');
        return ok(code);
      }

      return nok(code);
    }
  }
};

const tokenizeNonLazyContinuation: Tokenizer = function (effects, ok, nok) {
  const self = this;

  return start;

  function start(code: Code): State | undefined {
    if (code === codes.eof) {
      return ok(code);
    }

    effects.enter(types.lineEnding);
    effects.consume(code);
    effects.exit(types.lineEnding);
    return lineStart;
  }

  function lineStart(code: Code): State | undefined {
    return self.parser.lazy[self.now().line] ? nok(code) : ok(code);
  }
};

const nonLazyContinuation: Construct = {
  tokenize: tokenizeNonLazyContinuation,
  partial: true,
};

export const mathFlow: Construct = {
  tokenize: tokenizeMathFenced,
  concrete: true,
  name: 'mathFlow',
};
