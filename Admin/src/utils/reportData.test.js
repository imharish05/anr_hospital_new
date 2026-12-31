import test from 'node:test';
import assert from 'node:assert/strict';
import { stockRows, stockColumns } from './reportData.js';

test('stock displays only color and size from variants and includes subcategory', () => {
  const [row] = stockRows([{ id: 1, subcategory: { name: 'Scrubs' }, variants: [
    { id: 2, stock: 4, attributes: { Colour: 'Blue', size: 'XL', Fabric: 'Cotton' } }
  ] }]);
  const output = Object.fromEntries(Object.entries(stockColumns).map(([key,label]) => [label,row[key]]));
  assert.deepEqual([output.Subcategory,output.Color,output.Size,output.Units], ['Scrubs','Blue','XL',4]);
  assert.doesNotMatch(JSON.stringify(output), /Variant|Cotton/);
});
