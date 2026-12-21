import { type Config, createConfig } from '@redocly/openapi-core';

import { getDomain, isValidPlatformUrl, getPlatformUrl } from '../domains.js';

describe('domains', () => {
  describe('getDomain()', () => {
    afterEach(() => {
      delete process.env.REDOCLY_DOMAIN;
    });

    it('should return the domain from environment variable', () => {
      process.env.REDOCLY_DOMAIN = 'test-domain';

      expect(getDomain()).toBe('test-domain');
    });

    it('should return the default domain if no domain provided', () => {
      process.env.REDOCLY_DOMAIN = '';

      expect(getDomain()).toBe('https://app.cloud.redocly.com');
    });
  });

  describe('getPlatformUrl()', () => {
    let testConfig: Config;
    beforeAll(async () => {
      testConfig = await createConfig();
    });

    it('should return US API URL when US region specified', () => {
      expect(getPlatformUrl(testConfig, 'us')).toBe('https://app.cloud.redocly.com');
    });

    it('should return EU API URL when EU region specified', () => {
      expect(getPlatformUrl(testConfig, 'eu')).toBe('https://app.cloud.eu.redocly.com');
    });

    it('should return custom domain API URL when custom domain specified', () => {
      const customDomain = 'https://custom.domain.com';
      expect(getPlatformUrl(testConfig, customDomain)).toBe('https://custom.domain.com');
    });

    it('should return US API URL when no region specified', () => {
      expect(getPlatformUrl(testConfig)).toBe('https://app.cloud.redocly.com');
    });

    it('should use residency from config when no second parameter provided', async () => {
      const config = await createConfig({ residency: 'eu' });
      expect(getPlatformUrl(config)).toBe('https://app.cloud.eu.redocly.com');
    });

    it('should use fromProjectUrl from config when no residency provided', async () => {
      const config = await createConfig({
        scorecard: { fromProjectUrl: 'https://app.cloud.eu.redocly.com/org/test/project/test' },
      });
      expect(getPlatformUrl(config)).toBe('https://app.cloud.eu.redocly.com');
    });

    it('should use fromProjectUrl from the scorecardClassic config when no residency provided', async () => {
      const config = await createConfig({
        scorecardClassic: {
          fromProjectUrl: 'https://app.cloud.eu.redocly.com/org/test/project/test',
        },
      });
      expect(getPlatformUrl(config)).toBe('https://app.cloud.eu.redocly.com');
    });

    it('should prioritize second parameter over config residency and fromProjectUrl', async () => {
      const config = await createConfig({
        residency: 'us',
        scorecard: { fromProjectUrl: 'https://app.cloud.eu.redocly.com/org/test/project/test' },
      });
      expect(getPlatformUrl(config, 'eu')).toBe('https://app.cloud.eu.redocly.com');
    });

    it('should prioritize residency over fromProjectUrl when both are provided', async () => {
      const config = await createConfig({
        residency: 'us',
        scorecard: { fromProjectUrl: 'https://app.cloud.eu.redocly.com/org/test/project/test' },
      });
      expect(getPlatformUrl(config)).toBe('https://app.cloud.redocly.com');
    });

    it('should handle custom domain from second parameter', async () => {
      const config = await createConfig({ residency: 'us' });
      expect(getPlatformUrl(config, 'https://custom.redocly.com')).toBe(
        'https://custom.redocly.com'
      );
    });

    it('should handle fromProjectUrl with custom domain and port', async () => {
      const config = await createConfig({
        scorecard: { fromProjectUrl: 'https://custom.redocly.com:8080/org/test/project/test' },
      });
      expect(getPlatformUrl(config)).toBe('https://custom.redocly.com:8080');
    });

    it('should throw error for invalid residency or malformed URL', async () => {
      const config = await createConfig({ residency: 'invalid-region' });
      expect(() => getPlatformUrl(config)).toThrow('Invalid Redocly platform URL');
      expect(() => getPlatformUrl(testConfig, 'not-a-valid-url')).toThrow(
        'Invalid Redocly platform URL'
      );
    });

    it('should throw error for invalid fromProjectUrl', async () => {
      const config = await createConfig({
        scorecard: { fromProjectUrl: 'not-a-valid-url' },
      });
      expect(() => getPlatformUrl(config)).toThrow('Invalid Redocly platform URL');
    });
  });

  describe('isValidPlatformUrl', () => {
    it('should return true for default config', async () => {
      expect(isValidPlatformUrl('us')).toBe(true);
    });

    it('should return true when residency is a valid URL', async () => {
      expect(isValidPlatformUrl('https://app.cloud.cba.redocly.com')).toBe(true);
    });

    it('should return false when residency is not a valid URL', async () => {
      expect(isValidPlatformUrl('not-a-valid-url')).toBe(false);
    });

    it('should return false when residency has an invalid protocol', async () => {
      expect(isValidPlatformUrl('http:app.cloud.redocly.com')).toBe(false);
    });

    it('should accept http localhost URLs for local development', async () => {
      expect(isValidPlatformUrl('http://localhost')).toBe(true);
      expect(isValidPlatformUrl('http://localhost:8080')).toBe(true);
      expect(isValidPlatformUrl('http://127.0.0.1')).toBe(true);
    });

    it('should reject http URLs that are not localhost', async () => {
      expect(isValidPlatformUrl('http://app.cloud.redocly.com')).toBe(false);
    });
  });
});
