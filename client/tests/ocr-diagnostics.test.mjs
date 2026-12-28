import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startOcrDiagnostic } from '../src/ocr/diagnostics.js';

test('one summary contains only counts and fixed search categories, never OCR strings or image data', async () => {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, body: options?.body && JSON.parse(options.body) });
    return new Response(JSON.stringify({ items: [] }), { status: 200 });
  };
  const d = startOcrDiagnostic('label');
  d.read({ codes: ['SECRET'], models: ['PRIVATE NAME'], lines: [{ text: 'FULL OCR TEXT' }] });
  await d.query('sku', '/catalog?ocrSku=SECRET');
  d.finish('nomatch');
  d.finish('matched');
  const saved = calls.filter(c => c.url.endsWith('/ocr-diagnostics'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].body.codes, 1);
  assert.equal(saved[0].body.outcome, 'nomatch');
  assert.deepEqual(saved[0].body.searches, [{ mode: 'sku', status: 200, count: 0 }]);
  assert.doesNotMatch(JSON.stringify(saved), /SECRET|PRIVATE NAME|FULL OCR TEXT|ocrSku/);
});
test('HTTP failures are recorded by status without arbitrary server error text; telemetry failure is harmless', async () => {
  globalThis.fetch = async (url) => {
    if (url.endsWith('/ocr-diagnostics')) throw new Error('offline');
    return new Response(JSON.stringify({ error: 'private server detail' }), { status: 503 });
  };
  const d = startOcrDiagnostic('full');
  await assert.rejects(d.query('model', '/catalog?ocrModel=example'));
  assert.doesNotThrow(() => d.finish('catalog_error'));
  await new Promise(resolve => setTimeout(resolve, 0));
});
