import type { ResponseBodyModel, SchemaModel } from '../model.js';
import { sseFromResponses } from '../response.js';

describe('sseFromResponses', () => {
  const eventStream = (body: Partial<ResponseBodyModel>): ResponseBodyModel => ({
    contentType: 'text/event-stream',
    schema: { kind: 'unknown' },
    status: 200,
    ...body,
  });
  const order: SchemaModel = { kind: 'ref', name: 'Order' };
  const text: SchemaModel = { kind: 'scalar', scalar: 'string' };

  it('finds the event stream by its media type, whatever the case and the parameters', () => {
    const response = eventStream({ contentType: 'Text/Event-Stream; charset=utf-8' });

    expect(sseFromResponses([response])).toEqual({ dataKind: 'text' });
  });

  it('takes the item schema before the response schema', () => {
    const response = eventStream({ schema: text, itemSchema: order });

    expect(sseFromResponses([response])).toEqual({ eventSchema: order, dataKind: 'json' });
  });

  it('takes the response schema when the item schema has no type', () => {
    const response = eventStream({ schema: order, itemSchema: { kind: 'unknown' } });

    expect(sseFromResponses([response])).toEqual({ eventSchema: order, dataKind: 'json' });
  });

  it.each<[SchemaModel['kind'], 'json' | 'text']>([
    ['object', 'json'],
    ['ref', 'json'],
    ['array', 'json'],
    ['record', 'json'],
    ['union', 'json'],
    ['intersection', 'json'],
    ['scalar', 'text'],
    ['literal', 'text'],
    ['enum', 'text'],
    ['null', 'text'],
  ])('reads the events of a stream of %s as %s', (kind, dataKind) => {
    // Only the kind of the schema decides, so the rest of the schema is left out.
    const schema = { kind } as SchemaModel;

    expect(sseFromResponses([eventStream({ schema })])?.dataKind).toBe(dataKind);
  });
});
