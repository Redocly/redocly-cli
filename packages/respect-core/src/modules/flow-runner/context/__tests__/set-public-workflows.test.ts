import type { InputSchema } from '../../../../types.js';
import { mergeWorkflowInputs } from '../set-public-workflows.js';

describe('mergeWorkflowInputs', () => {
  const workflowInputSchema = {
    type: 'object',
    properties: {
      search: { type: 'string' },
      env: {
        type: 'object',
        required: ['CAFE_TOKEN'],
        properties: { CAFE_TOKEN: { type: 'string' } },
      },
    },
  };

  it('should report a required environment variable that is not set', () => {
    const onInvalidInputs = vi.fn();

    expect(
      mergeWorkflowInputs({
        inputs: { search: 'latte' },
        workflowInputSchema,
        env: { OTHER_VAR: 'ignored' },
        onInvalidInputs,
      })
    ).toEqual({ search: 'latte' });
    expect(onInvalidInputs).toHaveBeenCalledWith(
      "inputs/env must have required property 'CAFE_TOKEN'"
    );
  });

  it('should check the inputs schema against the given inputs only', () => {
    const onInvalidInputs = vi.fn();
    const singleInputSchema = { ...workflowInputSchema, maxProperties: 1 };

    expect(
      mergeWorkflowInputs({
        inputs: { search: 'latte' },
        workflowInputSchema: singleInputSchema,
        env: {},
        onInvalidInputs,
      })
    ).toEqual({ search: 'latte' });
    expect(onInvalidInputs).toHaveBeenCalledWith(
      "inputs/env must have required property 'CAFE_TOKEN'"
    );
  });

  it('should run with a boolean env schema', () => {
    const onInvalidInputs = vi.fn();

    expect(
      mergeWorkflowInputs({
        inputs: { search: 'latte' },
        workflowInputSchema: {
          type: 'object',
          properties: { search: { type: 'string' }, env: true },
        },
        env: {},
        onInvalidInputs,
      })
    ).toEqual({ search: 'latte' });
    expect(onInvalidInputs).not.toHaveBeenCalled();
  });

  it('should keep an env input when no environment variable is set', () => {
    const onInvalidInputs = vi.fn();

    expect(
      mergeWorkflowInputs({
        inputs: { env: { CAFE_TOKEN: 'from-cli' } },
        workflowInputSchema,
        env: {},
        onInvalidInputs,
      })
    ).toEqual({ env: { CAFE_TOKEN: 'from-cli' } });
    expect(onInvalidInputs).not.toHaveBeenCalled();
  });

  it.each([
    { envSchema: {}, inputs: {} },
    { envSchema: { type: 'object' }, inputs: {} },
    { envSchema: { type: 'string' }, inputs: {} },
    { envSchema: { type: 'string' }, inputs: { env: 'staging' } },
  ])(
    'should keep the inputs $inputs when the env schema $envSchema names no variables',
    ({ envSchema, inputs }) => {
      const onInvalidInputs = vi.fn();

      expect(
        mergeWorkflowInputs({
          inputs,
          workflowInputSchema: { type: 'object', properties: { env: envSchema } },
          env: { CAFE_TOKEN: 'from-env' },
          onInvalidInputs,
        })
      ).toEqual(inputs);
      expect(onInvalidInputs).not.toHaveBeenCalled();
    }
  );

  it('should pass the environment variables that an env schema inside allOf names', () => {
    expect(
      mergeWorkflowInputs({
        inputs: { size: 'big' },
        workflowInputSchema: {
          type: 'object',
          allOf: [
            workflowInputSchema,
            { type: 'object', properties: { size: { type: 'string' } } },
            {
              type: 'object',
              properties: { env: { type: 'object', additionalProperties: { type: 'string' } } },
            },
          ],
        },
        env: { CAFE_TOKEN: 'from-env', OTHER_VAR: 'ignored' },
      })
    ).toEqual({ size: 'big', env: { CAFE_TOKEN: 'from-env' } });
  });

  it('should use the env defaults of the conditional schema that applies', () => {
    const envSchema = (defaultUrl: string) => ({
      properties: { env: { properties: { CAFE_URL: { type: 'string', default: defaultUrl } } } },
    });

    expect(
      mergeWorkflowInputs({
        inputs: { stage: 'test' },
        workflowInputSchema: {
          type: 'object',
          properties: { stage: { type: 'string' } },
          if: { properties: { stage: { const: 'production' } } },
          then: envSchema('https://cafe.example.com'),
          else: envSchema('https://test.cafe.example.com'),
        } as InputSchema,
        env: {},
      })
    ).toEqual({ stage: 'test', env: { CAFE_URL: 'https://test.cafe.example.com' } });
  });
});
