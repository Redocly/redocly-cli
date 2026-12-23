import { logger } from '@redocly/openapi-core';

import type { CriterionObject, Step, TestContext } from '../../../../types.js';
import { CHECKS, DEFAULT_SEVERITY_CONFIGURATION } from '../../../checks/index.js';
import { checkCriteria } from '../../../flow-runner/success-criteria/check-success-criteria.js';

describe('checkSuccessCriteria', () => {
  const stepMock: Step = {
    stepId: 'stepId',
    'x-operation': {
      method: 'get',
      url: 'http://localhost:3000/some/path',
    },
    checks: [],
    response: {
      body: {},
      statusCode: 200,
      header: {},
      contentType: 'application/json',
    },
  };
  it('should return empty array if successCriteria is empty', () => {
    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [],
      ctx: {
        arazzo: 'some spec',
        info: {
          title: 'some title',
          version: 'some version',
          description: 'some description',
        },
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {},
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: {
                    'content-type': 'application/json',
                  },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        env: {},
        requests: {},
        responses: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: {
          logger,
        },
      } as unknown as TestContext,
    });
    expect(result).toEqual([]);
  });

  it('should return empty array if successCriteria is undefined', () => {
    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      ctx: {
        arazzo: 'some spec',
        info: {
          title: 'some title',
          version: 'some version',
          description: 'some description',
        },
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {},
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: {
                    'content-type': 'application/json',
                  },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        env: {},
        requests: {},
        responses: {},
        options: {
          logger,
        },
      } as unknown as TestContext,
    });
    expect(result).toEqual([]);
  });

  it('should process regex success criteria', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': {
        method: 'get',
        url: 'http://localhost:3000/some/path',
      },
      checks: [],
      response: {
        body: {
          slug: 'organization-1',
          name: 'respect-test-project-name',
        },
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    };

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          type: 'regex',
          context: '$statusCode',
          condition: '^200$',
        },
        {
          type: 'regex',
          context: '$response.body#/slug',
          condition: '/^organization-1/i',
        },
        {
          type: 'regex',
          context: '$response.body#/name',
          condition: '/respect-test-project-name/',
        },
      ],
      ctx: {
        arazzo: 'some spec',
        info: {
          title: 'some title',
          version: 'some version',
          description: 'some description',
        },
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {
                    slug: 'organization-1',
                  },
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: {
                    'content-type': 'application/json',
                  },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        env: {},
        requests: {},
        responses: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: {
          logger,
        },
      } as unknown as TestContext,
    });
    expect(result).toEqual([
      {
        message:
          'Checking regex criteria: {"type":"regex","context":"$statusCode","condition":"^200$"}',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '^200$',
      },
      {
        message:
          'Checking regex criteria: {"type":"regex","context":"$response.body#/slug","condition":"/^organization-1/i"}',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '/^organization-1/i',
      },
      {
        message:
          'Checking regex criteria: {"type":"regex","context":"$response.body#/name","condition":"/respect-test-project-name/"}',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '/respect-test-project-name/',
      },
    ]);
  });

  it('should process simple success criteria', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': {
        method: 'get',
        url: 'http://localhost:3000/some/path',
      },
      checks: [],
      response: {
        body: {
          items: [
            {
              sourceId: 'rem_00h3hbrz9cce4drnctvtx62rzr',
            },
            {
              sourceId: 'rem_00h3hbrz9cce4drnctvtx62rzr',
            },
          ],
        },
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    };
    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          condition: '$statusCode == 200',
        },
        {
          condition: '$response.body#/items/0/sourceId == "rem_00h3hbrz9cce4drnctvtx62rzr"',
        },
      ],
      ctx: {
        arazzo: 'some spec',
        info: {
          title: 'some title',
          version: 'some version',
          description: 'some description',
        },
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {},
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: {
                    'content-type': 'application/json',
                  },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        env: {},
        requests: {},
        responses: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: {
          logger,
        },
      } as unknown as TestContext,
    });
    expect(result).toEqual([
      {
        message: 'Checking simple criteria: {"condition":"$statusCode == 200"}',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$statusCode == 200',
      },
      {
        message:
          'Checking simple criteria: {"condition":"$response.body#/items/0/sourceId == \\"rem_00h3hbrz9cce4drnctvtx62rzr\\""}',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$response.body#/items/0/sourceId == "rem_00h3hbrz9cce4drnctvtx62rzr"',
      },
    ]);
  });

  it('should pass composite jsonpath criteria (RFC 9535)', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': { method: 'get', url: 'http://localhost:3000/some/path' },
      checks: [],
      response: {
        body: {
          received_headers: {
            'x-trace-id': 'A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1',
            'content-length': 23,
            filledList: ['one', 'two', 'three'],
            emptyList: [],
          },
          pets: ['dog', 'cat', 'bunny'],
          someProp: 'someValue',
          users: [{ name: 'Alice Wonderland' }, { name: 'Bob Smith' }],
        },
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.pets[?length(@) > 0]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?@.received_headers.x_trace_id == "A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1" && @.received_headers.content_length == 23]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.received_headers.filledList[?length(@) == 3]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?length(@.received_headers.filledList) == 3]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?count(@.received_headers.*) >= 4]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.users[?value(@.name) == "Bob Smith"]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?length(@.received_headers.filledList) > 2 && length(@.received_headers.emptyList) == 0]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?length(@.pets) == 3 && length(@.received_headers.filledList) == 3 && @.someProp == "someValue"]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.users[?search(@.name, "Alice")]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.users[?match(@.name, "Alice Wonderland")]]',
        },
      ],
      ctx: {
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {
                    received_headers: {
                      'x-trace-id': 'A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1',
                      'content-length': 23,
                      filledList: ['one', 'two', 'three'],
                      emptyList: [],
                    },
                    pets: ['dog', 'cat', 'bunny'],
                    someProp: 'someValue',
                  },
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: { 'content-type': 'application/json' },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        $response: {
          body: {
            received_headers: {
              'x-trace-id': 'A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1',
              'content-length': 23,
              filledList: ['one', 'two', 'three'],
              emptyList: [],
            },
            pets: ['dog', 'cat', 'bunny'],
            someProp: 'someValue',
          },
        },
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result).toEqual([
      {
        message: 'Checking jsonpath criteria: $[?@.pets[?length(@) > 0]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?@.pets[?length(@) > 0]]',
      },
      {
        message:
          'Checking jsonpath criteria: $[?@.received_headers.x_trace_id == "A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1" && @.received_headers.content_length == 23]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition:
          '$[?@.received_headers.x_trace_id == "A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1" && @.received_headers.content_length == 23]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.received_headers.filledList[?length(@) == 3]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?@.received_headers.filledList[?length(@) == 3]]',
      },
      {
        message: 'Checking jsonpath criteria: $[?length(@.received_headers.filledList) == 3]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?length(@.received_headers.filledList) == 3]',
      },
      {
        message: 'Checking jsonpath criteria: $[?count(@.received_headers.*) >= 4]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?count(@.received_headers.*) >= 4]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.users[?value(@.name) == "Bob Smith"]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?@.users[?value(@.name) == "Bob Smith"]]',
      },
      {
        message:
          'Checking jsonpath criteria: $[?length(@.received_headers.filledList) > 2 && length(@.received_headers.emptyList) == 0]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition:
          '$[?length(@.received_headers.filledList) > 2 && length(@.received_headers.emptyList) == 0]',
      },
      {
        message:
          'Checking jsonpath criteria: $[?length(@.pets) == 3 && length(@.received_headers.filledList) == 3 && @.someProp == "someValue"]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition:
          '$[?length(@.pets) == 3 && length(@.received_headers.filledList) == 3 && @.someProp == "someValue"]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.users[?search(@.name, "Alice")]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?@.users[?search(@.name, "Alice")]]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.users[?match(@.name, "Alice Wonderland")]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?@.users[?match(@.name, "Alice Wonderland")]]',
      },
    ]);
  });

  it('should fail composite jsonpath criteria (RFC 9535)', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': { method: 'get', url: 'http://localhost:3000/some/path' },
      checks: [],
      response: {
        body: {
          received_headers: {
            'x-trace-id': 'A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1',
            'content-length': 23,
            filledList: ['one', 'two', 'three'],
            emptyList: [],
          },
          pets: ['dog', 'cat', 'bunny'],
          someProp: 'someValue',
          users: [{ name: 'Alice Wonderland' }, { name: 'Bob Smith' }],
        },
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          type: {
            type: 'jsonpath',
            version: 'draft-goessner-dispatch-jsonpath-00',
          },
          context: '$response.body',
          condition: '$[?length(@.not_exists) > 2]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.pets[?length(@) == 0]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?@.received_headers.x_trace_id == "B-AaAaa-Aaaa-AaAA-AaAaaAAaaA1" && @.received_headers.content_length == 23]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.received_headers.filledList[?length(@) == 1]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?length(@.received_headers.filledList) == 1]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?count(@.received_headers.*) < 4]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.users[?value(@.name) == "Bob Wonderland"]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?length(@.received_headers.filledList) > 2 && length(@.received_headers.emptyList) == 3]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?length(@.pets) == 2 && length(@.received_headers.filledList) == 4 && @.someProp == "someValue"]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.users[?search(@.name, "Sammy")]]',
        },
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?@.users[?match(@.name, "Bob Wonderland")]]',
        },
      ],
      ctx: {
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {
                    received_headers: {
                      'x-trace-id': 'A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1',
                      'content-length': 23,
                      filledList: ['one', 'two', 'three'],
                      emptyList: [],
                    },
                    pets: ['dog', 'cat', 'bunny'],
                    someProp: 'someValue',
                  },
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: { 'content-type': 'application/json' },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        $response: {
          body: {
            received_headers: {
              'x-trace-id': 'A-AaAaa-Aaaa-AaAA-AaAaaAAaaA1',
              'content-length': 23,
              filledList: ['one', 'two', 'three'],
              emptyList: [],
            },
            pets: ['dog', 'cat', 'bunny'],
            someProp: 'someValue',
          },
        },
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result).toEqual([
      {
        message: 'Checking jsonpath criteria: $[?length(@.not_exists) > 2]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?length(@.not_exists) > 2]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.pets[?length(@) == 0]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?@.pets[?length(@) == 0]]',
      },
      {
        message:
          'Checking jsonpath criteria: $[?@.received_headers.x_trace_id == "B-AaAaa-Aaaa-AaAA-AaAaaAAaaA1" && @.received_headers.content_length == 23]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition:
          '$[?@.received_headers.x_trace_id == "B-AaAaa-Aaaa-AaAA-AaAaaAAaaA1" && @.received_headers.content_length == 23]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.received_headers.filledList[?length(@) == 1]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?@.received_headers.filledList[?length(@) == 1]]',
      },
      {
        message: 'Checking jsonpath criteria: $[?length(@.received_headers.filledList) == 1]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?length(@.received_headers.filledList) == 1]',
      },
      {
        message: 'Checking jsonpath criteria: $[?count(@.received_headers.*) < 4]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?count(@.received_headers.*) < 4]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.users[?value(@.name) == "Bob Wonderland"]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?@.users[?value(@.name) == "Bob Wonderland"]]',
      },
      {
        message:
          'Checking jsonpath criteria: $[?length(@.received_headers.filledList) > 2 && length(@.received_headers.emptyList) == 3]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition:
          '$[?length(@.received_headers.filledList) > 2 && length(@.received_headers.emptyList) == 3]',
      },
      {
        message:
          'Checking jsonpath criteria: $[?length(@.pets) == 2 && length(@.received_headers.filledList) == 4 && @.someProp == "someValue"]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition:
          '$[?length(@.pets) == 2 && length(@.received_headers.filledList) == 4 && @.someProp == "someValue"]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.users[?search(@.name, "Sammy")]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?@.users[?search(@.name, "Sammy")]]',
      },
      {
        message: 'Checking jsonpath criteria: $[?@.users[?match(@.name, "Bob Wonderland")]]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?@.users[?match(@.name, "Bob Wonderland")]]',
      },
    ]);
  });

  it('should pass jsonpath criteria for empty object response body', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': { method: 'get', url: 'http://localhost:3000/some/path' },
      checks: [],
      response: {
        body: {},
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?length(@) == 0]',
        },
      ],
      ctx: {
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {},
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: { 'content-type': 'application/json' },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result).toEqual([
      {
        message: 'Checking jsonpath criteria: $[?length(@) == 0]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition: '$[?length(@) == 0]',
      },
    ]);
  });

  it('should fail jsonpath criteria for empty object condition when body is non-empty', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': { method: 'get', url: 'http://localhost:3000/some/path' },
      checks: [],
      response: {
        body: { someProp: 'someValue' },
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition: '$[?length(@) == 0]',
        },
      ],
      ctx: {
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: { someProp: 'someValue' },
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: { 'content-type': 'application/json' },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result).toEqual([
      {
        message: 'Checking jsonpath criteria: $[?length(@) == 0]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$[?length(@) == 0]',
      },
    ]);
  });

  it('should resolve embedded runtime expressions inside jsonpath condition', () => {
    const stepMock: Step = {
      stepId: 'stepId',
      'x-operation': { method: 'get', url: 'http://localhost:3000/some/path' },
      checks: [],
      response: {
        body: { test: 'expected-value', id: 1 },
        statusCode: 200,
        header: {},
        contentType: 'application/json',
      },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
          context: '$response.body',
          condition:
            '$[?(@.test == {$steps.simple-object-step-1.outputs.test} && @.id == {$steps.simple-object-step-1.outputs.expectedId})]',
        },
      ],
      ctx: {
        workflows: [],
        $steps: {
          'simple-object-step-1': {
            outputs: {
              test: 'expected-value',
              expectedId: 1,
            },
          },
        },
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: { test: 'expected-value', id: 1 },
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: { 'content-type': 'application/json' },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result).toEqual([
      {
        message:
          'Checking jsonpath criteria: $[?(@.test == {$steps.simple-object-step-1.outputs.test} && @.id == {$steps.simple-object-step-1.outputs.expectedId})]',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: true,
        severity: 'error',
        condition:
          '$[?(@.test == {$steps.simple-object-step-1.outputs.test} && @.id == {$steps.simple-object-step-1.outputs.expectedId})]',
      },
    ]);
  });

  it('should return failed check', () => {
    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria: [
        {
          condition: '$statusCode === () => {throw new Error("error")}',
          type: 'simple',
        },
      ],
      ctx: {
        arazzo: 'some spec',
        info: {
          title: 'some title',
          version: 'some version',
          description: 'some description',
        },
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {},
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: {
                    'content-type': 'application/json',
                  },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        env: {},
        requests: {},
        responses: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: {
          logger,
        },
      } as unknown as TestContext,
    });
    expect(result).toEqual([
      {
        message:
          'Failed to pass {"condition":"$statusCode === () => {throw new Error(\\"error\\")}","type":"simple"}: Runtime expression is not valid: $statusCode === () => {throw new Error("error")}',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
        condition: '$statusCode === () => {throw new Error("error")}',
      },
    ]);
  });

  it('should return failed check if workflowId is undefined', () => {
    const result = checkCriteria({
      workflowId: undefined,
      step: stepMock,
      criteria: [
        {
          condition: '$statusCode === () => {throw new Error("error")}',
          type: 'simple',
        },
      ],
      ctx: {
        arazzo: 'some spec',
        info: {
          title: 'some title',
          version: 'some version',
          description: 'some description',
        },
        workflows: [],
        $workflows: {
          workflowId: {
            steps: {
              stepId: {
                response: {
                  body: {},
                  code: 200,
                  headers: new Headers(),
                  contentType: 'application/json',
                },
                request: {
                  queryParams: {},
                  pathParams: {},
                  headerParams: {},
                  url: '',
                  path: '',
                  method: '',
                  headers: {
                    'content-type': 'application/json',
                  },
                  body: {},
                },
              },
            },
          },
        },
        descriptions: '',
        env: {},
        requests: {},
        responses: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: {
          logger,
        },
      } as unknown as TestContext,
    });
    expect(result).toEqual([
      {
        message: 'Undefined workflowId for step stepId',
        name: CHECKS.SUCCESS_CRITERIA_CHECK,
        passed: false,
        severity: 'error',
      },
    ]);
  });

  it('should fail a criterion of a type that Respect does not support', () => {
    // a description that is not linted can have any type
    const criteria = [
      { type: 'xpath', context: '$response.body', condition: '/order/id' },
      {
        type: { type: 'xpath', version: 'xpath-30' },
        context: '$response.body',
        condition: '$orders/order',
      },
      {
        type: { type: 'jsonpointer', version: 'rfc6901' },
        context: '$response.body',
        condition: '/order/id',
      },
      { type: 'XPath', context: '$response.body', condition: '/order/id' },
    ] as CriterionObject[];

    const result = checkCriteria({
      workflowId: 'workflowId',
      step: stepMock,
      criteria,
      ctx: {
        $workflows: { workflowId: { steps: { stepId: {} } } },
        $steps: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result.map(({ passed, message }) => ({ passed, message }))).toMatchInlineSnapshot(`
      [
        {
          "message": "The "xpath" type criteria is not supported by Respect. Use \`simple\`, \`regex\`, or \`jsonpath\` instead.",
          "passed": false,
        },
        {
          "message": "The {"type":"xpath","version":"xpath-30"} type criteria is not supported by Respect. Use \`simple\`, \`regex\`, or \`jsonpath\` instead.",
          "passed": false,
        },
        {
          "message": "The {"type":"jsonpointer","version":"rfc6901"} type criteria is not supported by Respect. Use \`simple\`, \`regex\`, or \`jsonpath\` instead.",
          "passed": false,
        },
        {
          "message": "The "XPath" type criteria is not supported by Respect. Use \`simple\`, \`regex\`, or \`jsonpath\` instead.",
          "passed": false,
        },
      ]
    `);
  });

  it('should pass a jsonpath criterion with an embedded expression inside quotes', () => {
    const step = {
      stepId: 'stepId',
      checks: [],
      response: { body: { status: 'available' }, statusCode: 200, header: {} },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step,
      criteria: [
        {
          type: 'jsonpath',
          context: '$response.body',
          condition: '$[?(@.status == "{$inputs.expectedStatus}")]',
        },
      ],
      ctx: {
        $workflows: { workflowId: { steps: { stepId: {} } } },
        $steps: {},
        $inputs: { expectedStatus: 'available' },
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result.map((check) => check.passed)).toEqual([true]);
  });

  it('should evaluate a context with a JSON Pointer token that a condition cannot hold', () => {
    const step = {
      stepId: 'stepId',
      checks: [],
      response: {
        body: { 'hydra:member': [{ status: 'available' }], '@odata.context': 'orders' },
        statusCode: 200,
        header: {},
      },
    } as unknown as Step;

    const result = checkCriteria({
      workflowId: 'workflowId',
      step,
      criteria: [
        {
          type: 'jsonpath',
          context: '$response.body#/hydra:member/0',
          condition: '$[?(@.status == "available")]',
        },
        { type: 'regex', context: '$response.body#/@odata.context', condition: '^orders$' },
      ],
      ctx: {
        $workflows: { workflowId: { steps: { stepId: {} } } },
        $steps: {},
        severity: DEFAULT_SEVERITY_CONFIGURATION,
        options: { logger },
      } as unknown as TestContext,
    });

    expect(result.map((check) => check.passed)).toEqual([true, true]);
  });
});
