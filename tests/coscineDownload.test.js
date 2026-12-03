import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchCoscineResourceOptions, fetchCoscineResourceDetails, downloadCoscineFile } from '../src/services/coscineDownload.js';
import { parseTabularWorkbook } from '../src/services/tabularWorkbook.js';
import { serializeSelection } from '../src/services/nodeExchange.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test('resource name selection resolves the nested file path and exact bytes', async () => {
  const bytes = new TextEncoder().encode('Name,Value\nµ,12\n' + 'x,99\n'.repeat(100));
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, auth: options.headers.Authorization });
    if (url.includes('/projects?')) return Response.json({ data: [{ id: 'project', displayName: 'Project A' }] });
    if (url.includes('/projects/project/resources?')) return Response.json({ data: [{ id: 'resource', displayName: 'Results' }] });
    if (url.endsWith('/storage')) return Response.json({ data: [{ path: 'runs/', type: 'folder' }] });
    if (url.endsWith('/storage/runs')) return Response.json({ data: [{ path: 'runs/Trial #1/', type: 'folder' }] });
    if (url.endsWith('/storage/runs/Trial%20%231')) return Response.json({ data: [{ path: 'runs/Trial #1/µ data.csv', type: 'file' }] });
    if (url.endsWith('/content')) return new Response(bytes, { headers: { 'content-type': 'text/csv' } });
    throw new Error(`Unexpected ${url}`);
  };
  const options = await fetchCoscineResourceOptions('token');
  assert.equal(options.resources[0].resourceName, 'Results');
  assert.equal(options.resources[0].projectName, 'Project A');
  const details = await fetchCoscineResourceDetails('token', options.resources[0]);
  assert.equal(details.files[0].path, 'runs/Trial #1/µ data.csv');
  const response = await downloadCoscineFile('token', { ...options.resources[0], path: details.files[0].path });
  const blob = await response.blob();
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
  assert.equal(calls.filter((call) => call.url.endsWith('/content')).length, 1);
  assert.ok(calls.every((call) => call.auth === 'Bearer token'));
  assert.ok(calls.at(-1).url.includes('/storage/runs/Trial%20%231/%C2%B5%20data.csv/content'));
  assert.deepEqual(parseTabularWorkbook(await blob.arrayBuffer(), 5).rows,
    parseTabularWorkbook(bytes.buffer, 5).rows);
});

test('binary and empty download responses preserve all bytes', async () => {
  for (const bytes of [Uint8Array.of(0, 255, 1, 2), new Uint8Array(0)]) {
    globalThis.fetch = async () => new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } });
    const response = await downloadCoscineFile('Bearer token', { projectId: 'p', resourceId: 'r', path: 'data.bin' });
    const blob = await response.blob();
    assert.equal(blob.size, bytes.length);
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
  }
});

test('workflow exchange retains locator but omits downloaded and preview content', () => {
  const marker = 'SECRET_FILE_CONTENT';
  const exportJson = JSON.stringify(serializeSelection({
    nodes: [
      { id: 'a', type: 'coscineDownload', data: { locator: { projectId: 'p', resourceId: 'r', path: 'x.csv' }, file: new Blob([marker]) } },
      { id: 'b', type: 'previewTabular', data: { rows: [[marker]], headers: ['Value'] } },
    ],
    edges: [{ source: 'a', target: 'b' }],
  }));
  assert.ok(exportJson.includes('x.csv'));
  assert.ok(!exportJson.includes(marker));
});
