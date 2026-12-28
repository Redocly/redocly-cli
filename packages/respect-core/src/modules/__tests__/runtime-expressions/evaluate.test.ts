import { logger } from '@redocly/openapi-core';

import type { RuntimeExpressionContext } from '../../../types.js';
import { createFaker } from '../../faker.js';
import {
  evaluateJsonText,
  evaluateRuntimeExpressionPayload,
  evaluateRuntimeExpression,
  evaluateSingleRuntimeExpression,
} from '../../runtime-expressions/index.js';

const faker = createFaker();
const runtimeExpressionContext = {
  $workflows: {
    workflow1: {
      $steps: {
        step1: {
          $outputs: {
            output1: 'output1Value',
          },
          request: {
            header: {
              accept: 'application/json, application/problem+json',
              authorization: 'Basic Og==',
              'content-type': 'application/json',
            },
            path: {},
            query: {},
            url: 'https://redocly.com/_mock/docs/openapi/museum-api//museum-hours',
            method: 'get',
          },
          response: {
            body: [
              {
                date: '2021-09-01',
                timeOpen: '09:00',
                timeClose: '17:00',
              },
            ],
            statusCode: 200,
            header: {
              'content-type': 'application/json',
              age: '0',
              'x-frame-options': 'deny',
            },
            path: {},
            query: {},
          },
        },
        step2: {
          outputs: {
            ticketId: '382c0820-0530-4f4b-99af-13811ad0f17a',
          },
        },
        'step-three': {
          outputs: {
            hardcoded: '125',
            name: 'close',
            createdEventId: 'dad4bce8-f5cb-4078-a211-995864315e39',
            fullBody: {
              eventid: 'dad4bce8-f5cb-4078-a211-995864315e39',
              name: 'Mermaid Treasure Identification and Analysis',
              location: 'Under the seaaa 🦀 🎶 🌊.',
              eventdescription:
                'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
              dates: ['2023-12-15', '2023-12-22'],
              price: 0,
            },
          },
          request: {
            header: {
              'content-type': 'application/json',
              accept: 'application/json, application/problem+json',
              authorization: 'Basic Og==',
            },
            body: {
              test: '382c0820-0530-4f4b-99af-13811ad0f17a',
              name: 'Mermaid Treasure Identification and Analysis',
              location: 'Under the seaaa 🦀 🎶 🌊.',
              eventDescription:
                'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
              dates: ['2023-12-15', '2023-12-22'],
              price: 0,
              booleanValue: true,
              multiwordSecret: 'Bearer 382c0820-0530-4f4b-99af-13811ad0f17a',
            },
            path: {},
            query: {},
            url: 'https://redocly.com/_mock/docs/openapi/museum-api//special-events',
            method: 'post',
          },
          response: {
            body: {
              eventId: 'dad4bce8-f5cb-4078-a211-995864315e39',
              name: 'Mermaid Treasure Identification and Analysis',
              location: 'Under the seaaa 🦀 🎶 🌊.',
              eventDescription:
                'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
              dates: ['2023-12-15', '2023-12-22'],
              price: 0,
              items: [
                {
                  name: 'item1',
                  description: 'item1 description',
                },
                {
                  name: 'item2',
                  description: 'item2 description',
                },
              ],
            },
            statusCode: 201,
            header: {
              'content-type': 'application/json',
              'x-xss-protection': '1;mode=block;',
            },
            query: {},
            path: {},
            requestHeaders: {
              'content-type': 'application/json',
              accept: 'application/json, application/problem+json',
              authorization: 'Basic Og==',
            },
          },
        },
      },
      outputs: {
        bodyCopy: {
          name: 'Mermaid Treasure Identification and Analysis',
        },
      },
    },
  },
  $sourceDescriptions: {},
  $faker: faker,
  $steps: {
    step1: {
      outputs: {
        output1: 'output1Value',
        bodyCopy: {
          name: 'Mermaid Treasure Identification and Analysis',
        },
      },
      request: {
        header: {
          accept: 'application/json, application/problem+json',
          authorization: 'Basic Og==',
          'content-type': 'application/json',
        },
        path: {},
        query: {},
        url: 'https://redocly.com/_mock/docs/openapi/museum-api//museum-hours',
        method: 'get',
      },
      response: {
        body: [
          {
            date: '2021-09-01',
            timeOpen: '09:00',
            timeClose: '17:00',
          },
        ],
        statusCode: 200,
        header: {
          'content-type': 'application/json',
          age: '0',
          'x-frame-options': 'deny',
        },
        path: {},
        query: {},
      },
    },
    'step-three': {
      outputs: {
        hardcoded: '125',
        name: 'close',
        createdEventId: 'dad4bce8-f5cb-4078-a211-995864315e39',
        fullBody: {
          eventid: 'dad4bce8-f5cb-4078-a211-995864315e39',
          name: 'Mermaid Treasure Identification and Analysis',
          location: 'Under the seaaa 🦀 🎶 🌊.',
          eventdescription:
            'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
          dates: ['2023-12-15', '2023-12-22'],
          price: 0,
        },
      },
      request: {
        header: {
          'content-type': 'application/json',
          accept: 'application/json, application/problem+json',
          authorization: 'Basic Og==',
        },
        body: {
          test: '382c0820-0530-4f4b-99af-13811ad0f17a',
          name: 'Mermaid Treasure Identification and Analysis',
          location: 'Under the seaaa 🦀 🎶 🌊.',
          eventDescription:
            'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
          dates: ['2023-12-15', '2023-12-22'],
          price: 0,
          booleanValue: true,
          multiwordSecret: 'Bearer 382c0820-0530-4f4b-99af-13811ad0f17a',
        },
        path: {},
        query: {},
        url: 'https://redocly.com/_mock/docs/openapi/museum-api//special-events',
        method: 'post',
      },
      response: {
        body: {
          eventId: 'dad4bce8-f5cb-4078-a211-995864315e39',
          name: 'Mermaid Treasure Identification and Analysis',
          location: 'Under the seaaa 🦀 🎶 🌊.',
          eventDescription:
            'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
          dates: ['2023-12-15', '2023-12-22'],
          price: 0,
        },
        statusCode: 201,
        header: {
          connection: 'close',
          'content-type': 'application/json',
          date: 'Thu, 31 Oct 2024 09:25:29 GMT',
        },
        query: {},
        path: {},
        requestHeaders: {
          'content-type': 'application/json',
          accept: 'application/json, application/problem+json',
          authorization: 'Basic Og==',
        },
      },
    },
  },
  $response: {
    body: {
      eventId: 'dad4bce8-f5cb-4078-a211-995864315e39',
      name: 'Mermaid Treasure Identification and Analysis',
      location: 'Under the seaaa 🦀 🎶 🌊.',
      eventDescription: 'Join us as we review and classify a rare collection of 20 thingamabobs.',
      dates: ['2023-12-15', '2023-12-22'],
      price: 0,
      items: [
        {
          name: 'item1',
          description: 'item1 description',
        },
        {
          name: 'item2',
          description: 'item2 description',
        },
      ],
      device_code: '123',
      piNumber: 3.14,
    },
    statusCode: 201,
    header: {
      'content-type': 'application/json',
      date: 'Thu, 31 Oct 2024 09:25:29 GMT',
      server: 'Caddy',
    },
    query: {},
    path: {},
  },
  $request: {
    header: {
      'content-type': 'application/json',
      accept: 'application/json, application/problem+json',
      authorization: 'Basic Og==',
    },
    body: {
      test: '382c0820-0530-4f4b-99af-13811ad0f17a',
      name: 'Mermaid Treasure Identification and Analysis',
      location: 'Under the seaaa 🦀 🎶 🌊.',
      eventDescription:
        'Join us as we review and classify a rare collection of 20 thingamabobs, gadgets, gizmos, whoosits, and whatsits, kindly donated by Ariel.',
      dates: ['2023-12-15', '2023-12-22'],
      price: 0,
      booleanValue: true,
      multiwordSecret: 'Bearer 382c0820-0530-4f4b-99af-13811ad0f17a',
    },
    path: {},
    query: {},
  },
  $outputs: {
    bodyCopy: {
      name: 'Mermaid Treasure Identification and Analysis',
    },
  },
  $inputs: {
    env: {
      AUTH_TOKEN: 'secret',
    },
  },
  $components: {},
  $url: 'http://example.com',
  $method: 'get',
  $statusCode: 200,
} as unknown as RuntimeExpressionContext;

describe('evaluateRuntimeExpressionPayload', () => {
  it('should evaluate string value', () => {
    const payload = 'foo';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('foo');
  });

  it('should evaluate number value', () => {
    const payload = 32;
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(32);
  });

  it('should evaluate boolead value', () => {
    const payload = true;
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(true);
  });

  it('should evaluate simple runtime expression value', () => {
    const payload = '$statusCode';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(200);
  });

  it('should evaluate simple runtime expression value with dash', () => {
    const payload = '$request.header.content-type';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('application/json');
  });
  it('should evaluate simple runtime expression value with dot notation', () => {
    const payload = '$steps.step-three.outputs.fullBody.dates.0';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('2023-12-15');
  });

  it('should not evaluate query-language strings as runtime expressions', () => {
    const payload = {
      jsonpath: "$.items[*].attributes[?(@.type=='foo')]",
      xpath: '$bookstore/book[price>35]/title',
      sparql: 'SELECT $item WHERE { $item <http://example.com/type> "foo" }',
      opa: 'data.items[_].type == "foo"',
    };

    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(payload);
  });

  it('should evaluate {$faker.*} wrapped expression embedded in object payload', () => {
    const payload = { x: '{$faker.number.integer({ min: 5, max: 5 })}' };
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual({ x: '5' });
  });

  it('should evaluate {$faker.*} wrapped expression mixed with surrounding text', () => {
    const payload = '{$faker.number.integer({ min: 5, max: 5 })} suffix';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('5 suffix');
  });

  it('should evaluate $faker runtime expression value', () => {
    const payload = '$faker.number.integer({ min: 1, max: 10 })';
    expect(
      typeof evaluateRuntimeExpressionPayload({
        payload,
        context: runtimeExpressionContext,
        logger,
      })
    ).toBe('number');
  });

  it('should evaluate $faker inside string runtime expression value', () => {
    const payload = 'Some text {$faker.number.integer({ min: 1, max: 10 })}';
    const result = evaluateRuntimeExpressionPayload({
      payload,
      context: runtimeExpressionContext,
      logger,
    });
    expect(typeof result).toBe('string');
    expect(result).toMatch(/^Some text \d+$/);
  });

  it('should evaluate multiword runtime expression value', () => {
    const payload = 'Bearer {$steps.step-three.outputs.hardcoded}';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('Bearer 125');
  });

  it('should throw when an embedded runtime expression has no value', () => {
    const payload = 'Bearer {$outputs.accessToken}';
    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toThrowErrorMatchingInlineSnapshot(`
      [Error: Runtime expression '{$outputs.accessToken}' has no value. 
      Check that it references a step or workflow that has already run and sets this output, or an input that is provided.]
    `);
  });

  it('should evaluate multiword runtime expression with JsonPointer value', () => {
    const payload = 'Bearer {$request.body#/multiwordSecret}';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('Bearer Bearer 382c0820-0530-4f4b-99af-13811ad0f17a');
  });

  it('should evaluate xml with runtime expression values', () => {
    const payload = `
        <?xml version="1.0"?>
        <Travelerinformation>
          <name>{$steps.step-three.response.body.location}</name>
          <email>{$steps.step-three.response.body.name}</email>
          <adderes>Usa</adderes>
        </Travelerinformation>`;
    expect(evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger }))
      .toEqual(`
        <?xml version="1.0"?>
        <Travelerinformation>
          <name>Under the seaaa 🦀 🎶 🌊.</name>
          <email>Mermaid Treasure Identification and Analysis</email>
          <adderes>Usa</adderes>
        </Travelerinformation>`);
  });

  it('should evaluate runtime expressions nested in a JSON string', () => {
    const payload =
      '{"limit":1,"filter":{"name":"{$steps.step-three.response.body.name}","code":"{$steps.step-three.outputs.hardcoded}"}}';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(
      '{"limit":1,"filter":{"name":"Mermaid Treasure Identification and Analysis","code":"125"}}'
    );
  });

  it('should evaluate a $faker call and a runtime expression in the same JSON string', () => {
    const payload =
      '{"code":"{$steps.step-three.outputs.hardcoded}","id":"$faker.number.integer()"}';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toMatch(/^\{"code":"125","id":"\d+"\}$/);
  });

  it('should keep an expression without braces inside braces that are not an expression', () => {
    for (const payload of [
      '{ "code": $steps.step-three.outputs.hardcoded }',
      'query Menu($url: String) { menu(url: $url ) { name } }',
    ]) {
      expect(
        evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
      ).toEqual(payload);
    }
  });

  it('should evaluate x-www-form-urlencoded string with runtime expression values', () => {
    const payload =
      'client_id={$steps.step-three.response.body.location}&grant_type={$steps.step-three.response.body.location}';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual('client_id=Under the seaaa 🦀 🎶 🌊.&grant_type=Under the seaaa 🦀 🎶 🌊.');
  });

  it('should evaluate object runtime expression value', () => {
    const payload = '$response.body';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual({
      eventId: 'dad4bce8-f5cb-4078-a211-995864315e39',
      name: 'Mermaid Treasure Identification and Analysis',
      location: 'Under the seaaa 🦀 🎶 🌊.',
      device_code: '123',
      eventDescription: 'Join us as we review and classify a rare collection of 20 thingamabobs.',
      dates: ['2023-12-15', '2023-12-22'],
      price: 0,
      items: [
        {
          name: 'item1',
          description: 'item1 description',
        },
        {
          name: 'item2',
          description: 'item2 description',
        },
      ],
      piNumber: 3.14,
    });
  });

  it('should evaluate string runtime expression value', () => {
    const payload = '$response.body == "some string value"';
    const runtimeExpressionContext = {
      $response: {
        body: 'some string value',
      },
    } as unknown as RuntimeExpressionContext;
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(`some string value == "some string value"`);
  });

  it('should evaluate runctime expressions with url comparison', () => {
    const payload = '$url == "http://example.com"';
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual(`http://example.com == "http://example.com"`);
  });

  it('should evaluate requestBody object with runtime expression values', () => {
    const payload = {
      test: '$response.body#/eventId',
      name: '$response.body#/name',
      dates: ['$steps.step-three.outputs.fullBody.dates.0'],
      price: 0,
      booleanValue: true,
      multiwordSecret: 'Bearer {$inputs.env.AUTH_TOKEN}',
    };
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual({
      test: 'dad4bce8-f5cb-4078-a211-995864315e39',
      name: 'Mermaid Treasure Identification and Analysis',
      dates: ['2023-12-15'],
      price: 0,
      booleanValue: true,
      multiwordSecret: 'Bearer secret',
    });
  });

  it('should evaluate properties with underscore in runtime expression values', () => {
    expect(
      evaluateRuntimeExpressionPayload({
        payload: '$response.body#/device_code',
        context: runtimeExpressionContext,
        logger,
      })
    ).toEqual('123');
  });

  it('should evaluate a name that starts with an underscore or a digit, and an input with a JSON Pointer', () => {
    const context = {
      ...runtimeExpressionContext,
      $inputs: { _token: 'secret', '2fa': '123456', customer: { name: 'Ada' } },
    };

    expect(
      evaluateRuntimeExpressionPayload({
        payload: {
          token: '$inputs._token',
          code: '$inputs.2fa',
          customerName: '$inputs.customer#/name',
        },
        context,
        logger,
      })
    ).toEqual({ token: 'secret', code: '123456', customerName: 'Ada' });
  });

  it('should keep the file references of a multipart/form-data payload', () => {
    const payload = {
      name: 'test',
      singleFile: "$file('./test.yaml')",
      multipleFiles: ["$file('./logo.png')", "$file('./image.svg')"],
    };
    expect(
      evaluateRuntimeExpressionPayload({
        payload,
        context: runtimeExpressionContext,
        contentType: 'multipart/form-data',
        logger,
      })
    ).toEqual(payload);
  });

  it('should evaluate payload with different outputs access variations', () => {
    const payload = {
      name: '$outputs.bodyCopy#/name',
      name2: '$outputs.bodyCopy.name',
      name3: '$workflows.workflow1.outputs.bodyCopy#/name',
      name4: '$workflows.workflow1.outputs.bodyCopy.name',
      name5: '$steps.step1.outputs.bodyCopy.name',
      name6: '$steps.step1.outputs.bodyCopy#/name',
    };
    expect(
      evaluateRuntimeExpressionPayload({ payload, context: runtimeExpressionContext, logger })
    ).toEqual({
      name: 'Mermaid Treasure Identification and Analysis',
      name2: 'Mermaid Treasure Identification and Analysis',
      name3: 'Mermaid Treasure Identification and Analysis',
      name4: 'Mermaid Treasure Identification and Analysis',
      name5: 'Mermaid Treasure Identification and Analysis',
      name6: 'Mermaid Treasure Identification and Analysis',
    });
  });
});

describe('evaluateJsonText', () => {
  const context = { $inputs: { id: 42, name: 'a"b' } } as unknown as RuntimeExpressionContext;

  it('should escape a value inside a JSON string and insert it as it is outside', () => {
    expect(
      evaluateJsonText('{"name": "{$inputs.name}"}\n{"id": {$inputs.id}}', context, logger)
    ).toEqual('{"name": "a\\"b"}\n{"id": 42}');
  });

  it('should not take a quote in an expression for the start of a JSON string', () => {
    expect(
      evaluateJsonText(
        `{"same": {$inputs.name == 'a"b'}, "name": "{$inputs.name}"}`,
        context,
        logger
      )
    ).toEqual('{"same": true, "name": "a\\"b"}');
  });

  it('should keep the JSON that follows a $faker call without braces', () => {
    expect(
      evaluateJsonText('["$faker.string.uuid()"]', { ...context, $faker: faker }, logger)
    ).toMatch(/^\["[0-9a-f-]{36}"\]$/);
  });
});

describe('evaluateRuntimeExpression', () => {
  it('should evaluate string value', () => {
    const payload = 'foo';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual('foo');
  });

  it('should evaluate number value', () => {
    const payload = 32;
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(32);
  });

  it('should evaluate boolead value', () => {
    const payload = true;
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(true);
  });

  it('should evaluate simple runtime expression value', () => {
    const payload = '$statusCode';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(200);
  });

  it('should evaluate simple runtime expression value with dash', () => {
    const payload = '$request.header.content-type';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(
      'application/json'
    );
  });

  it('should evaluate simple runtime expression with ! condition', () => {
    const payload = '$request.header.content-type != "application/xml"';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(true);
  });

  it('should evaluate simple runtime expression comparing undefined', () => {
    const payload = '$request.body#/test != undefined';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(true);
    expect(
      evaluateRuntimeExpression(
        '$request.body#/test == "382c0820-0530-4f4b-99af-13811ad0f17a"',
        runtimeExpressionContext,
        logger
      )
    ).toEqual(true);
    expect(
      evaluateRuntimeExpression('$request.body#/price == 0', runtimeExpressionContext, logger)
    ).toEqual(true);
  });

  it('should evaluate simple runtime expression comparing empty array', () => {
    expect(
      evaluateRuntimeExpression('$response.body#/items == []', runtimeExpressionContext, logger)
    ).toEqual(false);
  });

  it('should evaluate chained runtime expression value with dash', () => {
    const payload =
      '{$request.header.content-type == "application/json" && $statusCode == 200 || $steps.step-three.outputs.hardcoded != 125}';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(true);
  });

  it('should evaluate simple runtime expression value with dot notation', () => {
    const payload = '$steps.step-three.outputs.fullBody.dates.0';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual(
      '2023-12-15'
    );
  });

  it('should evaluate $faker runtime expression value', () => {
    const payload = '$faker.number.integer({ min: 1, max: 10 })';
    expect(typeof evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toBe(
      'number'
    );
  });

  it('should evaluate $faker email runtime expression value', () => {
    const payload = '$faker.string.email({provider:"gmail"})';
    expect(typeof evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toBe(
      'string'
    );
  });

  it('should evaluate $faker runtime expression comparing numbers', () => {
    const payload = '$faker.number.integer({ min: 1, max: 10 }) < 20';
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toBe(true);
  });

  it('should evaluate $faker inside string runtime expression value', () => {
    const payload = 'Some text {$faker.number.integer({ min: 1, max: 10 })}';
    const result = evaluateRuntimeExpression(payload, runtimeExpressionContext, logger);
    expect(typeof result).toBe('string');
    expect(result).toMatch(/^Some text \d+$/);
  });

  it('should evaluete list runtime expression value', () => {
    const payload = ['foo', 'bar', '$statusCode'];
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual([
      'foo',
      'bar',
      200,
    ]);
  });

  it('should evaluate object runtime expression value', () => {
    const payload = {
      foo: 'bar',
      bar: '$statusCode',
    };
    expect(evaluateRuntimeExpression(payload, runtimeExpressionContext, logger)).toEqual({
      foo: 'bar',
      bar: 200,
    });
  });

  it('should evaluate runtime expression with case insensitive headers', () => {
    const expression =
      '$response.header.Content-Type == "application/json" && $response.header.coNTent-tYPe == "application/json"';
    expect(evaluateRuntimeExpression(expression, runtimeExpressionContext, logger)).toEqual(true);
  });

  it('should evaluate runtime expression with outputs', () => {
    const expression1 = '$outputs.bodyCopy#/name == "Mermaid Treasure Identification and Analysis"';
    const expression2 =
      '$workflows.workflow1.outputs.bodyCopy#/name == "Mermaid Treasure Identification and Analysis"';
    const expression3 =
      '$steps.step1.outputs.bodyCopy#/name == "Mermaid Treasure Identification and Analysis"';
    const expression5 =
      '$workflows.workflow1.outputs.bodyCopy.name == "Mermaid Treasure Identification and Analysis"';
    const expression6 =
      '$steps.step1.outputs.bodyCopy.name == "Mermaid Treasure Identification and Analysis"';
    const expression7 = '$outputs.bodyCopy.name == $steps.step1.outputs.bodyCopy.name';

    expect(evaluateRuntimeExpression(expression1, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression2, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression3, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression5, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression6, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression7, runtimeExpressionContext, logger)).toEqual(true);
  });

  it('should evaluate runtime expression with float numbers', () => {
    const expression1 = '3.14 == 3.14';
    const expression2 = '3.14 == $response.body#/piNumber';
    const expression3 = '$response.body#/piNumber > 3.14';
    expect(evaluateRuntimeExpression(expression1, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression2, runtimeExpressionContext, logger)).toEqual(true);
    expect(evaluateRuntimeExpression(expression3, runtimeExpressionContext, logger)).toEqual(false);
  });

  it('should not rewrite string values that contain a dot followed by a digit', () => {
    const token = 'rdsc_scimc_abcdefghijklmnopqrstuv.7fKBCS4zQ';
    const quoted = 'say "hi.1"';
    const context = {
      $response: { body: { token, quoted } },
    } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression('$response.body#/token', context, logger)).toEqual(token);
    expect(evaluateRuntimeExpression('$response.body#/quoted', context, logger)).toEqual(quoted);
    expect(
      evaluateRuntimeExpression(`$response.body#/token == "${token}"`, context, logger)
    ).toEqual(true);
    expect(
      evaluateRuntimeExpressionPayload({
        payload: 'Bearer {$response.body#/token}',
        context,
        logger,
      })
    ).toEqual(`Bearer ${token}`);
  });

  it('should not rewrite expression-like text inside string values', () => {
    const note = 'copied from $steps.first-step.response.header.Content-Type';
    const context = { $response: { body: { note } } } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression('$response.body#/note', context, logger)).toEqual(note);
  });

  it('should not rewrite single-quoted string literals in a comparison', () => {
    const context = { $inputs: { version: '1.0.0-rc.1' } } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression("$inputs.version == '1.0.0-rc.1'", context, logger)).toEqual(
      true
    );
  });

  it('should evaluate an output whose name contains a dot', () => {
    const context = {
      $steps: {
        'create-order': {
          outputs: { 'order.status': 'placed', order: { items: [{ id: 'prd_1' }] } },
        },
      },
    } as unknown as RuntimeExpressionContext;

    expect(
      evaluateRuntimeExpression(
        "$steps.create-order.outputs.order.status == 'placed'",
        context,
        logger
      )
    ).toEqual(true);
    expect(
      evaluateRuntimeExpression('$steps.create-order.outputs.order.items.0.id', context, logger)
    ).toEqual('prd_1');
  });

  it('should evaluate list runtime expression value', () => {
    const expression = '$response.body#/items';
    expect(evaluateRuntimeExpression(expression, runtimeExpressionContext, logger)).toEqual([
      {
        name: 'item1',
        description: 'item1 description',
      },
      {
        name: 'item2',
        description: 'item2 description',
      },
    ]);
  });

  it('should treat values from the context as data, never as code', () => {
    const globals = globalThis as { respectInjected?: unknown };
    const context = {
      $request: { body: { code: '||(globalThis.respectInjected = process.pid)||' } },
      $response: {
        body: { value: '$request.body#/code', reference: '$steps.login.outputs.token#/x' },
      },
      $steps: { login: { outputs: { token: { x: '||(globalThis.respectInjected = 1)||' } } } },
    } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression('$response.body#/value', context, logger)).toEqual(
      '$request.body#/code'
    );
    expect(evaluateRuntimeExpression('$response.body#/reference', context, logger)).toEqual(
      '$steps.login.outputs.token#/x'
    );
    expect(
      evaluateRuntimeExpression('$response.body#/value == "$request.body#/code"', context, logger)
    ).toEqual(true);
    expect(globals.respectInjected).toBeUndefined();
  });

  it('should read only own properties of the context', () => {
    const context = { $inputs: { name: 'ann' } } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression('$inputs.constructor', context, logger)).toBeUndefined();
    expect(evaluateRuntimeExpression('$inputs.name.length', context, logger)).toEqual(3);
  });

  it('should decode escaped JSON Pointer segments', () => {
    const context = {
      $response: { body: { 'a/b': 1, 'c~d': 2, items: ['x', 'y'] } },
    } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression('$response.body#/a~1b', context, logger)).toEqual(1);
    expect(evaluateRuntimeExpression('$response.body#/c~0d', context, logger)).toEqual(2);
    expect(evaluateRuntimeExpression('$response.body#/items.length == 2', context, logger)).toEqual(
      true
    );
  });

  it('should throw for a JSON Pointer that reaches no value and name the cause', () => {
    expect(() =>
      evaluateRuntimeExpression('$response.body#/missing == 1', runtimeExpressionContext, logger)
    ).toThrow(
      `Error in resolving runtime expression '$response.body#/missing == 1': JSON Pointer "/missing" reaches no value.`
    );
  });

  it('should not resolve the right side of || and && when the left side decides the result', () => {
    const context = { $statusCode: 404, $inputs: {} } as unknown as RuntimeExpressionContext;

    expect(
      evaluateRuntimeExpression(
        '$statusCode == 404 || $steps.nope.outputs.id == 1',
        context,
        logger
      )
    ).toEqual(true);
    expect(
      evaluateRuntimeExpression(
        '$inputs.optional == undefined || $inputs.optional.enabled == true',
        context,
        logger
      )
    ).toEqual(true);
    expect(
      evaluateRuntimeExpression(
        '$statusCode == 200 && $steps.nope.outputs.id == 1',
        context,
        logger
      )
    ).toEqual(false);
  });

  it('should read JSON Pointer segments with the characters the grammar allows', () => {
    const context = {
      $response: { body: { 'a+b': 1, "it's": 2 } },
    } as unknown as RuntimeExpressionContext;

    expect(evaluateRuntimeExpression('$response.body#/a+b', context, logger)).toEqual(1);
    expect(evaluateRuntimeExpression("$response.body#/it's == 2", context, logger)).toEqual(true);
  });
});

describe('evaluateRuntimeExpressionPayload with a Selector Object', () => {
  const context = {
    $inputs: { menuItemName: 'tea' },
    $response: {
      body: {
        object: 'list',
        page: { limit: 10, 'next-page': { 'page-token': 'abc' } },
        items: [
          { id: 'prd_0000000000seedtrams0000000', name: 'tiramisu' },
          { id: 'prd_0000000000seedteabv0000000', name: 'tea' },
        ],
      },
    },
  } as unknown as RuntimeExpressionContext;

  it('should return the value a singular JSONPath query selects', () => {
    const payload = { context: '$response.body', selector: '$.items[1].name', type: 'jsonpath' };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual('tea');
  });

  it('should return every value a JSONPath filter selects, with an embedded expression resolved', () => {
    const payload = {
      context: '$response.body',
      selector: '$.items[?(@.name == {$inputs.menuItemName})].id',
      type: { type: 'jsonpath', version: 'rfc9535' },
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual([
      'prd_0000000000seedteabv0000000',
    ]);
  });

  it('should insert an embedded expression inside quotes as text', () => {
    const payload = {
      inDoubleQuotes: {
        context: '$response.body',
        selector: '$.items[?(@.name == "{$inputs.menuItemName}")].id',
        type: 'jsonpath',
      },
      inSingleQuotes: {
        context: '$response.body',
        selector: "$.items[?(@.name == '{$inputs.menuItemName}')].id",
        type: 'jsonpath',
      },
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      inDoubleQuotes: ['prd_0000000000seedteabv0000000'],
      inSingleQuotes: ['prd_0000000000seedteabv0000000'],
    });
  });

  it('should resolve embedded expressions inside and outside quotes in one selector', () => {
    const payload = {
      context: '$response.body',
      selector:
        '$.items[?(@.name != "it\\"s" && @.name == "{$inputs.menuItemName}" && @.name == {$inputs.menuItemName})].id',
      type: 'jsonpath',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual([
      'prd_0000000000seedteabv0000000',
    ]);
  });

  it('should escape the quotes of an embedded value inside quotes', () => {
    const payload = {
      context: '$inputs.notes',
      selector: '$[?(@.text == "{$inputs.quotedNote}")].id',
      type: 'jsonpath',
    };

    expect(
      evaluateRuntimeExpressionPayload({
        payload,
        context: {
          ...context,
          $inputs: {
            quotedNote: 'a "hot" tea\\',
            notes: [
              { id: 1, text: 'a "hot" tea\\' },
              { id: 2, text: 'a hot tea' },
            ],
          },
        },
        logger,
      })
    ).toEqual([1]);
  });

  it('should return an empty list when a JSONPath filter selects nothing', () => {
    const payload = {
      context: '$response.body',
      selector: '$.items[?(@.name == "espresso")].id',
      type: 'jsonpath',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual([]);
  });

  it('should return the value a JSON Pointer selects', () => {
    const payload = { context: '$response.body', selector: '/items/0/id', type: 'jsonpointer' };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual(
      'prd_0000000000seedtrams0000000'
    );
  });

  it('should select by a key that has a hyphen and keep the keys of the selected value', () => {
    const payload = {
      token: {
        context: '$response.body',
        selector: '/page/next-page/page-token',
        type: 'jsonpointer',
      },
      nextPage: { context: '$response.body', selector: "$.page['next-page']", type: 'jsonpath' },
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      token: 'abc',
      nextPage: { 'page-token': 'abc' },
    });
  });

  it('should keep a file in a payload', () => {
    const file = new Blob(['photo']);
    const payload = {
      photo: file,
      name: { context: '$response.body', selector: '$.items[0].name', type: 'jsonpath' },
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      photo: file,
      name: 'tiramisu',
    });
  });

  it('should evaluate a Selector Object nested in a payload and keep other objects as they are', () => {
    const payload = {
      limit: { context: '$response.body', selector: '$.page.limit', type: 'jsonpath' },
      element: { context: 'page', selector: '.title', type: 'css' },
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      limit: 10,
      element: { context: 'page', selector: '.title', type: 'css' },
    });
  });

  it('should throw when a singular JSONPath query selects no value', () => {
    const payload = { context: '$response.body', selector: '$.items[5].name', type: 'jsonpath' };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: JSONPath selector "$.items[5].name" selects no value in "$response.body".]`
    );
  });

  it('should throw on an invalid JSONPath selector', () => {
    const payload = { context: '$response.body', selector: '$.items[', type: 'jsonpath' };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: Invalid JSONPath selector "$.items[": Expected "'", "*", "-", "0", ":", "?", "\\"", [1-9], or [\\t-\\n\\r ] but end of input found.]`
    );
  });

  it('should throw when the context has no value', () => {
    const payload = { context: '$inputs.missing', selector: '$[*]', type: 'jsonpath' };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: Selector context "$inputs.missing" has no value.]`
    );
  });

  it('should throw on a selector type that is not supported', () => {
    const payload = { context: '$response.body', selector: '/list/items', type: 'xpath' };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: Selector type "xpath" is not supported. Use "jsonpath" (RFC 9535) or "jsonpointer".]`
    );
  });

  it('should throw on a JSONPath version that is not supported', () => {
    const payload = {
      context: '$response.body',
      selector: '$.items[0].name',
      type: { type: 'jsonpath', version: 'draft-goessner-dispatch-jsonpath-00' },
    };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: Selector type {"type":"jsonpath","version":"draft-goessner-dispatch-jsonpath-00"} is not supported. Use "jsonpath" (RFC 9535) or "jsonpointer".]`
    );
  });

  it('should throw on a JSON Pointer version that is not supported', () => {
    const payload = {
      context: '$response.body',
      selector: '/items/0/name',
      type: { type: 'jsonpointer', version: 'rfc0000' },
    };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: Selector type {"type":"jsonpointer","version":"rfc0000"} is not supported. Use "jsonpath" (RFC 9535) or "jsonpointer".]`
    );
  });

  it('should throw on a JSON Pointer that does not start with a slash', () => {
    const payload = { context: '$response.body', selector: 'items', type: 'jsonpointer' };

    expect(() =>
      evaluateRuntimeExpressionPayload({ payload, context, logger })
    ).toThrowErrorMatchingInlineSnapshot(
      `[Error: Invalid JSON Pointer selector "items". A JSON Pointer is empty or starts with "/".]`
    );
  });
});

describe('a value that holds a single runtime expression', () => {
  const context = {
    $request: {
      query: { $filter: "name eq 'tea'", 'page[size]': 10 },
      path: { 'user.id': 'usr_1' },
    },
    $response: {
      body: {
        id: 'ord_1',
        '@odata.nextLink': 'https://cafe.example/orders?page=2',
        'hydra:member': [{ id: 'ord_1', owner: 'usr_1' }],
        'first name': 'Ada',
        café: 'Redocly Cafe',
      },
    },
    $steps: { 'create-order': { outputs: { order: { id: { value: 7 } } } } },
  } as unknown as RuntimeExpressionContext;

  it('should read a JSON Pointer token with the characters the Arazzo ABNF allows', () => {
    const payload = {
      nextLink: '$response.body#/@odata.nextLink',
      firstOrderId: '$response.body#/hydra:member/0/id',
      cafe: '$response.body#/café',
      firstName: '{$response.body#/first name}',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      nextLink: 'https://cafe.example/orders?page=2',
      firstOrderId: 'ord_1',
      cafe: 'Redocly Cafe',
      firstName: 'Ada',
    });
  });

  it('should read a JSON Pointer with a dot as a key first, and then as a key with a property', () => {
    const context = {
      $response: {
        body: {
          'hydra:member': [{ id: 'ord_1' }, { id: 'ord_2' }],
          'odata.count': 2,
          items: ['tea'],
          'items.length': 'key',
        },
      },
    } as unknown as RuntimeExpressionContext;
    const payload = {
      memberCount: '$response.body#/hydra:member.length',
      secondOrderId: '$response.body#/hydra:member.1.id',
      count: '$response.body#/odata.count',
      key: '$response.body#/items.length',
      itemCount: '$response.body#/items/0.length',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      memberCount: 2,
      secondOrderId: 'ord_2',
      count: 2,
      key: 'key',
      itemCount: 3,
    });
    expect(evaluateRuntimeExpression('$response.body#/odata.count == 2', context, logger)).toEqual(
      true
    );
    expect(() =>
      evaluateRuntimeExpressionPayload({
        payload: '$response.body#/hydra:total.length',
        context,
        logger,
      })
    ).toThrow(
      `Error in resolving runtime expression '$response.body#/hydra:total.length': JSON Pointer "/hydra:total.length" reaches no value.`
    );
  });

  it('should read a query or a path name up to the end of the expression', () => {
    const payload = {
      filter: '$request.query.$filter',
      pageSize: '$request.query.page[size]',
      userId: '$request.path.user.id',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      filter: "name eq 'tea'",
      pageSize: 10,
      userId: 'usr_1',
    });
  });

  it('should read the dots of an output name as a property chain before a JSON Pointer', () => {
    const payload = '$steps.create-order.outputs.order.id#/value';

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual(7);
  });

  it('should evaluate an embedded expression in a string', () => {
    const payload = '{$response.body#/@odata.nextLink}&size={$request.query.page[size]}';

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual(
      'https://cafe.example/orders?page=2&size=10'
    );
  });

  it('should evaluate an expression with spaces inside the curly braces', () => {
    const payload = {
      firstName: '{ $response.body#/first name }',
      link: 'next={ $response.body#/@odata.nextLink }',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      firstName: 'Ada',
      link: 'next=https://cafe.example/orders?page=2',
    });
  });

  it('should keep a value with a space and an expression that Respect does not support as text', () => {
    const payload = {
      message: '$response.body#/id is ready',
      self: '$self',
      messagePayload: '$message.payload#/id',
    };

    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      message: 'ord_1 is ready',
      self: '$self',
      messagePayload: '$message.payload#/id',
    });
  });

  it('should throw for a JSON Pointer that reaches no value', () => {
    const payload = '$response.body#/@odata.count';

    expect(() => evaluateRuntimeExpressionPayload({ payload, context, logger })).toThrow(
      `Error in resolving runtime expression '$response.body#/@odata.count': JSON Pointer "/@odata.count" reaches no value.`
    );
  });

  it('should evaluate a context, also with a space in a JSON Pointer token', () => {
    const payload = {
      byPointer: {
        context: '$response.body#/hydra:member',
        selector: '/0/id',
        type: 'jsonpointer',
      },
      byPath: {
        context: '$response.body',
        selector: "$['hydra:member'][?@.owner == {$request.path.user.id}].id",
        type: 'jsonpath',
      },
    };

    expect(evaluateSingleRuntimeExpression('$response.body#/first name', context, logger)).toEqual(
      'Ada'
    );
    expect(evaluateRuntimeExpressionPayload({ payload, context, logger })).toEqual({
      byPointer: 'ord_1',
      byPath: ['ord_1'],
    });
  });

  it('should parse a condition as before', () => {
    expect(() =>
      evaluateRuntimeExpression('$response.body#/@odata.count > 0', context, logger)
    ).toThrow('Runtime expression is not valid: $response.body#/@odata.count > 0');
    expect(() =>
      evaluateRuntimeExpression("$request.query.$filter == 'tea'", context, logger)
    ).toThrow("Runtime expression is not valid: $request.query.$filter == 'tea'");
  });
});
