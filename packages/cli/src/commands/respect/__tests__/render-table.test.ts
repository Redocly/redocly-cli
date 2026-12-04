import { stripAnsiCodes } from '../../../utils/strip-ansi-codes.js';
import { renderTable, type Cell } from '../render-table.js';

function cell(text: string): Cell {
  return { text, paint: (paintedText) => paintedText };
}

describe('renderTable', () => {
  it('should continue long texts on the next line when the table is wider than the maximal width', () => {
    const table = renderTable(
      ['Operations of resources/cafe.yaml', 'Parameters', 'Response codes', 'Schema properties'],
      [
        [
          cell(
            'x /orders/{orderId}/items/{orderItemId}/customizations GET\n  listOrderItemCustomizations'
          ),
          cell('includeUnavailableCustomizations (query)'),
          cell('200\n404'),
          cell('[].menuItem.customizations[].priceAdjustment (200)\ndetails (404)'),
        ],
        [cell('✓ /menu-item-images/{menuItemId} GET\n  getMenuItemPhoto'), undefined, cell('200')],
      ],
      { groupHeader: { title: 'Not covered', firstColumn: 1 }, maxWidth: 80 }
    );

    expect(stripAnsiCodes(table)).toMatchInlineSnapshot(`
      "┌───────────────────┬──────────────────────────────────────────────────────────┐
      │ Operations of     │ Not covered                                              │
      │   resources/cafe  ├────────────────────┬────────────────┬────────────────────┤
      │   .yaml           │ Parameters         │ Response codes │ Schema properties  │
      ├───────────────────┼────────────────────┼────────────────┼────────────────────┤
      │ x /orders         │ includeUnavailable │ 200            │ [].menuItem        │
      │   /{orderId}      │   Customizations   │ 404            │   .customizations[ │
      │   /items          │   (query)          │                │   ]                │
      │   /{orderItemId}  │                    │                │   .priceAdjustment │
      │   /customizations │                    │                │   (200)            │
      │   GET             │                    │                │ details (404)      │
      │   listOrderItemCu │                    │                │                    │
      │   stomizations    │                    │                │                    │
      │ ✓ /menu-item      │                    │ 200            │                    │
      │   -images         │                    │                │                    │
      │   /{menuItemId}   │                    │                │                    │
      │   GET             │                    │                │                    │
      │   getMenuItemPhot │                    │                │                    │
      │   o               │                    │                │                    │
      └───────────────────┴────────────────────┴────────────────┴────────────────────┘
      "
    `);
  });
});
