// Micromark extension that finds math: `$a$` inside a line and `$$` fenced blocks.
// It emits the same tokens as `micromark-extension-math`, which the rules read.
//
// The tokenizers in this folder are adapted from the syntax part of
// micromark-extension-math 3.1.0 (https://github.com/micromark/micromark-extension-math).
// That package also has an HTML renderer, which needs `katex`; this copy leaves it out.
//
// (The MIT License)
//
// Copyright (c) 2020 Titus Wormer <tituswormer@gmail.com>
//
// Permission is hereby granted, free of charge, to any person obtaining
// a copy of this software and associated documentation files (the
// 'Software'), to deal in the Software without restriction, including
// without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to
// permit persons to whom the Software is furnished to do so, subject to
// the following conditions:
//
// The above copyright notice and this permission notice shall be
// included in all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND,
// EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
// IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
// CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
// TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
// SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { codes } from 'micromark-util-symbol';
import type { Extension } from 'micromark-util-types';

import { mathFlow } from './math-flow.js';
import { mathText } from './math-text.js';

// Micromark only accepts its built-in token types, so add ours here.
declare module 'micromark-util-types' {
  interface TokenTypeMap {
    mathFlow: 'mathFlow';
    mathFlowFence: 'mathFlowFence';
    mathFlowFenceMeta: 'mathFlowFenceMeta';
    mathFlowFenceSequence: 'mathFlowFenceSequence';
    mathFlowValue: 'mathFlowValue';
    mathText: 'mathText';
    mathTextData: 'mathTextData';
    mathTextPadding: 'mathTextPadding';
    mathTextSequence: 'mathTextSequence';
  }
}

export function math(): Extension {
  return {
    flow: { [codes.dollarSign]: mathFlow },
    text: { [codes.dollarSign]: mathText },
  };
}
