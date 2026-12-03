/** Node labels for displaying existing Tabular workflow exports in Vue Flow. */
export const workflowNodeLabels = Object.freeze({
  tabularFile: 'Tabular file',
  previewTabular: 'Preview tabular data',
  columnDescription: 'Column descriptions',
  headerSchema: 'Header schema',
  metadataForm: 'Metadata form',
  profileSearch: 'Metadata profile search',
  quantityKind: 'Quantity kinds',
  unit: 'Units',
  terminology: 'Terminology service',
  roCrate: 'RO-Crate',
  coscine: 'Coscine',
  pythonScript: 'Python script',
  n8nCommunity: 'n8n community node',
});

export const supportedPreviewTypes = ['tabularFile', 'previewTabular'];

export function canConnectPreview(connection, nodes, edges = []) {
  const source = nodes.find((node) => node.id === connection.source);
  const target = nodes.find((node) => node.id === connection.target);
  return source?.type === 'tabularFile' &&
    target?.type === 'previewTabular' &&
    !edges.some((edge) => edge.source === connection.source && edge.target === connection.target);
}

export function startingPreviewWorkflow() {
  return {
    nodes: [
      { id: 'table', type: 'tabularFile', position: { x: 80, y: 100 }, data: { label: 'Tabular file' } },
      { id: 'preview', type: 'previewTabular', position: { x: 440, y: 100 }, data: { label: 'Preview tabular data' } },
    ],
    edges: [{ id: 'table-preview', source: 'table', target: 'preview', type: 'smoothstep' }],
  };
}
