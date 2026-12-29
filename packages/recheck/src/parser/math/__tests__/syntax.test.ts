import { describe, expect, it } from 'vitest';

import { parseMarkdown } from '../../index.js';

const mathTokens = (content: string) =>
  parseMarkdown(content)
    .flat.filter((token) => token.type.startsWith('math'))
    .map((token) => `${token.type} ${JSON.stringify(token.text)}`);

describe('math in a line', () => {
  it('finds math between single dollar signs', () => {
    expect(mathTokens('Lift $C_L$ here.\n')).toEqual([
      'mathText "$C_L$"',
      'mathTextSequence "$"',
      'mathTextData "C_L"',
      'mathTextSequence "$"',
    ]);
  });

  it('keeps a dollar sequence of another length as part of the math', () => {
    expect(mathTokens('$$a$b$$\n')).toEqual([
      'mathText "$$a$b$$"',
      'mathTextSequence "$$"',
      'mathTextData "a$b"',
      'mathTextSequence "$$"',
    ]);
  });

  it('marks one space at each end as padding when the math has other content', () => {
    expect(mathTokens('$ a b $\n')).toEqual([
      'mathText "$ a b $"',
      'mathTextSequence "$"',
      'mathTextPadding " "',
      'mathTextData "a b"',
      'mathTextPadding " "',
      'mathTextSequence "$"',
    ]);
  });

  it('continues math over a line ending', () => {
    expect(mathTokens('$a\nb$\n')).toEqual([
      'mathText "$a\\nb$"',
      'mathTextSequence "$"',
      'mathTextData "a"',
      'mathTextData "b"',
      'mathTextSequence "$"',
    ]);
  });

  it('finds no math when the closing dollar sign is missing', () => {
    expect(mathTokens('It costs $5 today.\n')).toEqual([]);
  });

  it('starts math at a dollar sign that follows an escaped one', () => {
    expect(mathTokens('\\$$a$\n')).toEqual([
      'mathText "$a$"',
      'mathTextSequence "$"',
      'mathTextData "a"',
      'mathTextSequence "$"',
    ]);
  });

  it('does not start math at a dollar sign that follows another one', () => {
    expect(mathTokens('$$a$\n')).toEqual([]);
  });
});

describe('math in a fenced block', () => {
  it('finds a block between two lines of dollar signs', () => {
    expect(mathTokens('$$\nx = 1\ny = 2\n$$\n')).toEqual([
      'mathFlow "$$\\nx = 1\\ny = 2\\n$$"',
      'mathFlowFence "$$"',
      'mathFlowFenceSequence "$$"',
      'mathFlowValue "x = 1"',
      'mathFlowValue "y = 2"',
      'mathFlowFence "$$"',
      'mathFlowFenceSequence "$$"',
    ]);
  });

  it('reads the text after the opening dollar signs as meta', () => {
    expect(mathTokens('$$asciimath\nx < y\n$$\n')).toEqual([
      'mathFlow "$$asciimath\\nx < y\\n$$"',
      'mathFlowFence "$$asciimath"',
      'mathFlowFenceSequence "$$"',
      'mathFlowFenceMeta "asciimath"',
      'mathFlowValue "x < y"',
      'mathFlowFence "$$"',
      'mathFlowFenceSequence "$$"',
    ]);
  });

  it('closes only on a line with at least as many dollar signs as the opening line', () => {
    expect(mathTokens('$$$\na\n$$\nb\n$$$$\n')).toEqual([
      'mathFlow "$$$\\na\\n$$\\nb\\n$$$$"',
      'mathFlowFence "$$$"',
      'mathFlowFenceSequence "$$$"',
      'mathFlowValue "a"',
      'mathFlowValue "$$"',
      'mathFlowValue "b"',
      'mathFlowFence "$$$$"',
      'mathFlowFenceSequence "$$$$"',
    ]);
  });

  it('runs to the end of the document without a closing line', () => {
    expect(mathTokens('$$\na\n')).toEqual([
      'mathFlow "$$\\na\\n"',
      'mathFlowFence "$$"',
      'mathFlowFenceSequence "$$"',
      'mathFlowValue "a"',
    ]);
  });

  it('ends at the end of the block quote that holds it', () => {
    expect(mathTokens('> $$\n> a\n\nb\n')).toEqual([
      'mathFlow "$$\\n> a"',
      'mathFlowFence "$$"',
      'mathFlowFenceSequence "$$"',
      'mathFlowValue "a"',
    ]);
  });

  it('finds no block when the opening line has one dollar sign', () => {
    expect(mathTokens('$\na\n')).toEqual([]);
  });
});
