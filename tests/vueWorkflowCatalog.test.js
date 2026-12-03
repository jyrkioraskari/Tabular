import assert from 'node:assert/strict';
import test from 'node:test';
import { canConnectPreview, startingPreviewWorkflow, workflowNodeLabels } from '../src/vue/workflowCatalog.js';
import { serializeSelection, validateImportPayload } from '../src/services/nodeExchange.js';

test('Vue preview opens the shared Tabular workflow format and only creates supported links', () => {
  const workflow = startingPreviewWorkflow();
  const payload = serializeSelection({ ...workflow, name: 'Example' });
  const imported = validateImportPayload(payload, {
    knownTypes: Object.keys(workflowNodeLabels),
  });

  assert.equal(imported.error, undefined);
  assert.equal(imported.nodes.length, 2);
  assert.equal(imported.edges.length, 1);
  assert.equal(imported.nodes.find((node) => node.type === 'tabularFile')?.data.label, 'Tabular file');

  const file = imported.nodes.find((node) => node.type === 'tabularFile');
  const preview = imported.nodes.find((node) => node.type === 'previewTabular');
  assert.equal(canConnectPreview({ source: file.id, target: preview.id }, imported.nodes), true);
  assert.equal(canConnectPreview({ source: preview.id, target: file.id }, imported.nodes), false);
  assert.equal(canConnectPreview({ source: file.id, target: preview.id }, imported.nodes, imported.edges), false);
});
