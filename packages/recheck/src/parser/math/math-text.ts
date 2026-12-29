// Math inside a line: `$a$`, `$$a$$`. The closing sequence must have as many `$` as
// the opening one. Adapted from micromark-extension-math (MIT © Titus Wormer); the
// license is in syntax.ts.
import { markdownLineEnding } from 'micromark-util-character';
import { codes, types } from 'micromark-util-symbol';
import type {
  Code,
  Construct,
  Event,
  State,
  Token,
  TokenizeContext,
  Tokenizer,
} from 'micromark-util-types';

const tokenizeMathText: Tokenizer = function (effects, ok, nok) {
  let sizeOpen = 0;
  let size: number;
  let token: Token;

  return start;

  function start(code: Code): State | undefined {
    effects.enter('mathText');
    effects.enter('mathTextSequence');
    return sequenceOpen(code);
  }

  function sequenceOpen(code: Code): State | undefined {
    if (code === codes.dollarSign) {
      effects.consume(code);
      sizeOpen++;
      return sequenceOpen;
    }

    effects.exit('mathTextSequence');
    return between(code);
  }

  function between(code: Code): State | undefined {
    if (code === codes.eof) {
      return nok(code);
    }

    if (code === codes.dollarSign) {
      token = effects.enter('mathTextSequence');
      size = 0;
      return sequenceClose(code);
    }

    // Tabs don't work, and virtual spaces don't make sense.
    if (code === codes.space) {
      effects.enter('space');
      effects.consume(code);
      effects.exit('space');
      return between;
    }

    if (markdownLineEnding(code)) {
      effects.enter(types.lineEnding);
      effects.consume(code);
      effects.exit(types.lineEnding);
      return between;
    }

    effects.enter('mathTextData');
    return data(code);
  }

  function data(code: Code): State | undefined {
    if (
      code === codes.eof ||
      code === codes.space ||
      code === codes.dollarSign ||
      markdownLineEnding(code)
    ) {
      effects.exit('mathTextData');
      return between(code);
    }

    effects.consume(code);
    return data;
  }

  function sequenceClose(code: Code): State | undefined {
    if (code === codes.dollarSign) {
      effects.consume(code);
      size++;
      return sequenceClose;
    }

    if (size === sizeOpen) {
      effects.exit('mathTextSequence');
      effects.exit('mathText');
      return ok(code);
    }

    // A sequence of another length is part of the math.
    token.type = 'mathTextData';
    return data(code);
  }
};

function resolveMathText(events: Event[]): Event[] {
  let tailExitIndex = events.length - 4;
  let headEnterIndex = 3;
  let index: number;
  let enter: number | undefined;

  // The math starts and ends with a line ending or a space.
  if (
    (events[headEnterIndex][1].type === types.lineEnding ||
      events[headEnterIndex][1].type === 'space') &&
    (events[tailExitIndex][1].type === types.lineEnding ||
      events[tailExitIndex][1].type === 'space')
  ) {
    index = headEnterIndex;

    // With data between them, the two are padding.
    while (++index < tailExitIndex) {
      if (events[index][1].type === 'mathTextData') {
        events[tailExitIndex][1].type = 'mathTextPadding';
        events[headEnterIndex][1].type = 'mathTextPadding';
        headEnterIndex += 2;
        tailExitIndex -= 2;
        break;
      }
    }
  }

  // Merge adjacent spaces and data.
  index = headEnterIndex - 1;
  tailExitIndex++;

  while (++index <= tailExitIndex) {
    if (enter === undefined) {
      if (index !== tailExitIndex && events[index][1].type !== types.lineEnding) {
        enter = index;
      }
    } else if (index === tailExitIndex || events[index][1].type === types.lineEnding) {
      events[enter][1].type = 'mathTextData';

      if (index !== enter + 2) {
        events[enter][1].end = events[index - 1][1].end;
        events.splice(enter + 2, index - enter - 2);
        tailExitIndex -= index - enter - 2;
        index = enter + 2;
      }

      enter = undefined;
    }
  }

  return events;
}

function previous(this: TokenizeContext, code: Code): boolean {
  // If there is a previous code, there is always a tail.
  return (
    code !== codes.dollarSign ||
    this.events[this.events.length - 1][1].type === types.characterEscape
  );
}

export const mathText: Construct = {
  tokenize: tokenizeMathText,
  resolve: resolveMathText,
  previous,
  name: 'mathText',
};
