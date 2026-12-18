import * as path from 'path';
import { describe, it, expect } from 'vitest';

import type { ScopedSegment } from '../../scopes/types.js';
import type { NormalizedRule } from '../../types/index.js';
import {
  fileMatchesAnyPattern,
  nonProseRanges,
  shouldProcessFile,
  shouldSkipLine,
} from '../utils.js';

// Patterns match the path relative to this folder, not relative to the working directory.
const configDir = path.resolve('/project');

describe('exceptions', () => {
  function createTestRule(exceptions?: { files?: string[]; lines?: string[] }): NormalizedRule {
    return {
      name: 'recheck/no-trailing-spaces',
      shortName: 'no-trailing-spaces',
      severity: 'error',
      message: 'Remove trailing spaces.',
      link: '',
      scope: 'all',
      exceptions,
      assertions: { 'no-trailing-spaces': {} },
    };
  }

  it('should skip a file matching an exceptions.files pattern and process one that does not', () => {
    const rule = createTestRule({ files: ['docs/*.md'] });
    expect(shouldProcessFile(path.join(configDir, 'docs/api-reference.md'), rule, configDir)).toBe(
      false
    );
    expect(shouldProcessFile(path.join(configDir, 'regular-doc.md'), rule, configDir)).toBe(true);
  });

  describe('excludes and appliesTo', () => {
    const inDocs = path.join(configDir, 'docs/page.md');
    const inBlog = path.join(configDir, 'blog/post.md');

    it('should skip files matching an excludes pattern', () => {
      const rule = { ...createTestRule(), excludes: ['blog/**'] };
      expect(shouldProcessFile(inBlog, rule, configDir)).toBe(false);
      expect(shouldProcessFile(inDocs, rule, configDir)).toBe(true);
    });

    it('should process only files matching an appliesTo pattern', () => {
      const rule = { ...createTestRule(), appliesTo: ['docs/**'] };
      expect(shouldProcessFile(inDocs, rule, configDir)).toBe(true);
      expect(shouldProcessFile(inBlog, rule, configDir)).toBe(false);
    });

    it('should match a pattern against the path relative to the config folder, not the working directory', () => {
      const rule = { ...createTestRule(), appliesTo: ['docs/**'] };
      expect(shouldProcessFile(inDocs, rule, configDir)).toBe(true);
      // From the `docs` folder the path is `page.md`, which has no `docs` part.
      expect(shouldProcessFile(inDocs, rule, path.join(configDir, 'docs'))).toBe(false);
    });

    it('should let excludes win over appliesTo', () => {
      const rule = { ...createTestRule(), appliesTo: ['docs/**'], excludes: ['docs/page.md'] };
      expect(shouldProcessFile(inDocs, rule, configDir)).toBe(false);
    });
  });

  describe('fileMatchesAnyPattern', () => {
    it('should match when any pattern matches the basename, relative path, or a path suffix', () => {
      const file = path.join(configDir, 'docs/guides/intro.md');
      expect(fileMatchesAnyPattern(file, ['nope.md', 'intro.md'], configDir)).toBe(true);
      expect(fileMatchesAnyPattern(file, ['docs/**'], configDir)).toBe(true);
      expect(fileMatchesAnyPattern(file, ['guides/*.md'], configDir)).toBe(true);
    });

    it('should not match when no pattern matches, or when the list is empty', () => {
      const file = path.join(configDir, 'docs/guides/intro.md');
      expect(fileMatchesAnyPattern(file, ['blog/**', '*.mdx'], configDir)).toBe(false);
      expect(fileMatchesAnyPattern(file, [], configDir)).toBe(false);
    });
  });

  describe('line exceptions', () => {
    it('should skip lines containing exception text', () => {
      const rule = createTestRule({ lines: ['British spellings such as'] });

      const shouldSkip1 = shouldSkipLine(
        'British spellings such as "colour" are allowed here',
        rule
      );
      const shouldSkip2 = shouldSkipLine('Normal content with trailing spaces   ', rule);

      expect(shouldSkip1).toBe(true);
      expect(shouldSkip2).toBe(false);
    });

    it('should support multiple line exception patterns', () => {
      const rule = createTestRule({ lines: ['Code example:', '// ignore-lint'] });

      const shouldSkip1 = shouldSkipLine('Code example: const x = 1;   ', rule);
      const shouldSkip2 = shouldSkipLine('const y = 2; // ignore-lint   ', rule);
      const shouldSkip3 = shouldSkipLine('Regular content   ', rule);

      expect(shouldSkip1).toBe(true);
      expect(shouldSkip2).toBe(true);
      expect(shouldSkip3).toBe(false);
    });

    it('should work case-sensitively', () => {
      const rule = createTestRule({ lines: ['Code Example'] });

      const shouldSkip1 = shouldSkipLine('Code Example: test   ', rule);
      const shouldSkip2 = shouldSkipLine('code example: test   ', rule);

      expect(shouldSkip1).toBe(true);
      expect(shouldSkip2).toBe(false);
    });
  });
});

describe('nonProseRanges', () => {
  const segment = (content: string, maskedRanges?: ScopedSegment['maskedRanges']) =>
    ({ content, maskedRanges }) as ScopedSegment;

  it('should return the inline code spans of the segment', () => {
    expect(nonProseRanges(segment('use `a` and `b`'))).toEqual([
      { start: 4, end: 7 },
      { start: 12, end: 15 },
    ]);
  });

  it('should skip code spans when includeCode is set', () => {
    expect(nonProseRanges(segment('use `a`'), true)).toEqual([]);
  });

  it('should add the masked markdoc ranges to the code spans, and keep them when includeCode is set', () => {
    const masked = [{ start: 0, end: 3 }];
    const seg = segment('xxx `a`', masked);
    expect(nonProseRanges(seg)).toEqual([{ start: 4, end: 7 }, ...masked]);
    expect(nonProseRanges(seg, true)).toEqual(masked);
  });
});
