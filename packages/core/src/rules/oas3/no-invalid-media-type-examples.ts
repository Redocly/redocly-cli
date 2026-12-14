import type { Context as AjvContext } from '@redocly/ajv/dist/2020.js';

import { isRef, type Location } from '../../ref-utils.js';
import type { Oas3Example, Oas3MediaType } from '../../typings/openapi.js';
import { isDefined } from '../../utils/is-defined.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { AjvValidator } from '../ajv.js';
import { getExampleValueToValidate, validateExample } from '../utils.js';

const isXmlMediaType = (mediaTypeName: string | number) =>
  /(\/|\+)xml\s*(;|$)/i.test(String(mediaTypeName));

export const ValidContentExamples: Oas3Rule = (opts) => {
  const validator = new AjvValidator();

  const skip = (mediaType: Oas3MediaType) => {
    return mediaType.schema === undefined;
  };

  const leave = (context: AjvContext) => (mediaType: Oas3MediaType, ctx: UserContext) => {
    const { location, resolve } = ctx;

    if (isDefined(mediaType.example)) {
      resolveAndValidateExample(mediaType.example, location.child('example'));
    } else if (isPlainObject(mediaType.examples)) {
      for (const exampleName of Object.keys(mediaType.examples)) {
        resolveAndValidateExample(
          mediaType.examples[exampleName],
          location.child(['examples', exampleName]),
          true
        );
      }
    }

    function resolveAndValidateExample(
      example: Oas3Example | any,
      location: Location,
      isMultiple?: boolean
    ) {
      if (isRef(example)) {
        const resolved = resolve<Oas3Example>(example);
        if (!resolved.location) return;
        location = resolved.location;
        example = resolved.node;
      }

      let exampleValue = example;
      let isSerialized = true;
      if (isMultiple) {
        const selected = getExampleValueToValidate(example);
        if (!selected) return;
        exampleValue = selected.value;
        location = location.child(selected.field);
        isSerialized = selected.field === 'value';
      }

      // an XML `example` or `value` is written as a serialized string, so it cannot be checked
      // against the schema; `dataValue` holds the data itself and is still checked
      if (isSerialized && typeof exampleValue === 'string' && isXmlMediaType(ctx.key)) return;

      validateExample({
        example: exampleValue,
        schema: mediaType.schema!,
        options: {
          location,
          ctx,
          validator,
          allowAdditionalProperties: !!opts.allowAdditionalProperties,
          ajvContext: context,
        },
        reference: 'https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples',
      });
    }
  };

  return {
    Parameter: {
      MediaType: {
        skip,
        leave: leave({ apiContext: 'request' }),
      },
    },
    RequestBody: {
      MediaType: {
        skip,
        leave: leave({ apiContext: 'request' }),
      },
    },
    Response: {
      MediaType: {
        skip,
        leave: leave({ apiContext: 'response' }),
      },
    },
  };
};
