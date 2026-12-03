import { addEdge } from '@xyflow/vue';
import { shallowRef, onUnmounted, watch } from 'vue';
import pythonLogo from '../assets/python-logo.svg';
import n8nCommunityIcon from '../assets/n8n-community.svg';
import { fetchAimsApplicationProfileDefinition } from '../services/aimsApi';
import { serializeColumnDescriptionsToTurtle } from '../services/columnDescriptionRdf';
import {
  downloadJsonFile,
  readJsonFile,
  sanitizeNodeData,
  serializeSelection,
  validateImportPayload,
} from '../services/nodeExchange';
import {
  DEFAULT_PYTHON_NODE_CODE,
  collectPythonInputs,
  runPythonNode,
} from '../services/pythonNodeClient';
import { serializeTabularDataInWorker } from '../services/tabularDataRdfService';
import { parseTabularWorkbook } from '../services/tabularWorkbook';
import { collectN8nInputs, runN8nNode } from '../services/n8nNodeClient';
import tabularFileIcon from '../assets/tabular-file-icon.png';
import spreadsheetIcon from '../assets/matt-icons_text-x-office-generic-spreadsheet.svg';
import tabularSchemaIcon from '../assets/tabular_schema.png';
import metadataFormIcon from '../assets/Architetto_--_Formulario.svg';
import aimsIcon from '../assets/aims.png';
import roCrateLogo from '../assets/RO-Crate.png';
import qudtAvatar from '../assets/qudt-avatar.jpg';
import coscineLogo from '../assets/coscine_rgb.svg';


const TERMINOLOGY_LOGO_URL = 'https://terminology.nfdi4ing.de/ts/nfdi4ing_updated_logo.png';
const knownNodeTypes = ['coscineDownload','tabularFile','previewTabular','columnDescription','headerSchema','metadataForm','profileSearch','quantityKind','unit','terminology','roCrate','coscine','pythonScript','n8nCommunity'];
const nodeTypes = Object.fromEntries(knownNodeTypes.map((type) => [type, true]));

function applyEdgeChanges(changes, edges) {
  let result = edges;
  for (const change of changes) {
    if (change.type === 'remove') result = result.filter((edge) => edge.id !== change.id);
    else if (change.type === 'select') result = result.map((edge) => edge.id === change.id && edge.selected !== change.selected ? { ...edge, selected: change.selected } : edge);
  }
  return result;
}

const tabularPreviewEdgeStyle = { stroke: '#2563eb', strokeWidth: 2 };
const columnDescriptionRdfDebounceMs = 300;
/**
 * Highlights connections that carry workflow data between compatible nodes.
 * The styling is visual only; data propagation is handled by deriveNodeData().
 */
function getEdgeLabel(sourceType, targetType) {
  if (targetType === 'n8nCommunity') return 'n8n input';
  if (sourceType === 'n8nCommunity' && targetType === 'pythonScript') return 'n8n result';
  if (targetType === 'pythonScript') return 'python input';
  if (sourceType === 'metadataForm' && targetType === 'roCrate') return 'metadata';
  if (sourceType === 'metadataForm' && targetType === 'coscine') return 'metadata';
  if (sourceType === 'columnDescription' && targetType === 'roCrate') {
    return 'column description';
  }
  if (sourceType === 'headerSchema' && targetType === 'roCrate') {
    return 'column description';
  }
  if (
    ['tabularFile', 'coscineDownload'].includes(sourceType) &&
    ['previewTabular', 'columnDescription', 'headerSchema', 'roCrate'].includes(
      targetType,
    )
  ) {
    return 'file';
  }
  if (sourceType === 'quantityKind' && targetType === 'unit') return 'unit';
  if (
    sourceType === 'terminology' &&
    ['columnDescription', 'headerSchema'].includes(targetType)
  ) {
    return 'terminology';
  }
  if (
    sourceType === 'unit' &&
    ['columnDescription', 'headerSchema'].includes(targetType)
  ) {
    return 'unit';
  }
  if (sourceType === 'profileSearch' && targetType === 'metadataForm') {
    return 'metadata profile';
  }
  if (sourceType === 'coscine' && targetType === 'metadataForm') {
    return 'metadata profile';
  }
  if (sourceType === 'roCrate' && targetType === 'coscine') return 'RO-Crate';
  return '';
}

function applySemanticEdgeStyle(edge, nodes, invalidated = false) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const sourceType = nodeTypesById.get(edge.source);
  const targetType = nodeTypesById.get(edge.target);
  const label = getEdgeLabel(sourceType, targetType);

  if (
    (['tabularFile', 'coscineDownload'].includes(sourceType) &&
      ['previewTabular', 'columnDescription', 'headerSchema'].includes(
        targetType,
      )) ||
    (sourceType === 'profileSearch' && targetType === 'metadataForm') ||
    (sourceType === 'quantityKind' && targetType === 'unit') ||
    (sourceType === 'terminology' &&
      ['columnDescription', 'headerSchema'].includes(targetType)) ||
    (sourceType === 'unit' && ['columnDescription', 'headerSchema'].includes(targetType)) ||
    ([
      'tabularFile', 'coscineDownload',
      'metadataForm',
      'columnDescription',
      'headerSchema',
    ].includes(sourceType) && targetType === 'roCrate') ||
    (sourceType === 'roCrate' && targetType === 'coscine') ||
    (sourceType === 'coscine' && targetType === 'metadataForm') ||
    (sourceType === 'metadataForm' && targetType === 'coscine') ||
    targetType === 'pythonScript' ||
    targetType === 'n8nCommunity'
  ) {
    const color = invalidated ? '#dc2626' : tabularPreviewEdgeStyle.stroke;
    return {
      ...edge,
      animated: !invalidated,
      label: invalidated ? `${label} (inactive)` : label,
      labelStyle: { fill: color, fontSize: 12, fontWeight: 600 },
      labelBgStyle: { fill: '#ffffff', fillOpacity: 0.9 },
      labelBgPadding: [4, 2],
      labelBgBorderRadius: 4,
      style: {
        ...tabularPreviewEdgeStyle,
        stroke: color,
        strokeDasharray: invalidated ? '7 5' : undefined,
      },
    };
  }

  return edge;
}

function isSupportedConnection(connection, nodes, edges = []) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const sourceType = nodeTypesById.get(connection.source);
  const targetType = nodeTypesById.get(connection.target);

  if (
    ['profileSearch', 'coscine'].includes(sourceType) &&
    targetType === 'metadataForm'
  ) {
    const alreadyHasProfileInput = edges.some(
      (edge) =>
        edge.target === connection.target &&
        ['profileSearch', 'coscine'].includes(nodeTypesById.get(edge.source)),
    );

    if (alreadyHasProfileInput) {
      return false;
    }
  }

  // Python script nodes are sinks: any node may feed them, they feed nothing.
  if (targetType === 'pythonScript') {
    return true;
  }
  if (targetType === 'n8nCommunity') {
    return Boolean(sourceType) && connection.source !== connection.target;
  }

  return (
    (['tabularFile', 'coscineDownload'].includes(sourceType) &&
      ['previewTabular', 'columnDescription', 'headerSchema', 'roCrate'].includes(
        targetType,
      )) ||
    (['columnDescription', 'headerSchema'].includes(sourceType) &&
      targetType === 'roCrate') ||
    (sourceType === 'quantityKind' && targetType === 'unit') ||
    (sourceType === 'terminology' &&
      ['columnDescription', 'headerSchema'].includes(targetType)) ||
    (sourceType === 'unit' && ['columnDescription', 'headerSchema'].includes(targetType)) ||
    (sourceType === 'profileSearch' && targetType === 'metadataForm') ||
    (sourceType === 'metadataForm' && targetType === 'roCrate') ||
    (sourceType === 'metadataForm' && targetType === 'coscine') ||
    (sourceType === 'roCrate' && targetType === 'coscine') ||
    (sourceType === 'coscine' && targetType === 'metadataForm')
  );
}

function annotateMetadataFormProfileInputs(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const inputByFormId = new Map();

  // A Coscine resource profile takes precedence over an AIMS profile. The
  // retained AIMS edge is styled as inactive elsewhere in the workflow.
  for (const sourceType of ['profileSearch', 'coscine']) {
    for (const edge of edges) {
      if (
        nodeTypesById.get(edge.source) === sourceType &&
        nodeTypesById.get(edge.target) === 'metadataForm'
      ) {
        inputByFormId.set(
          edge.target,
          sourceType === 'coscine' ? 'Coscine' : 'Metadata Profile Search',
        );
      }
    }
  }

  return nodes.map((node) =>
    node.type === 'metadataForm'
      ? {
          ...node,
          data: {
            ...node.data,
            metadataProfileInput: inputByFormId.get(node.id) || '',
          },
        }
      : node,
  );
}

function styleWorkflowEdges(edges, nodes) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const coscineFormIds = new Set(
    edges
      .filter(
        (edge) =>
          nodeTypesById.get(edge.source) === 'coscine' &&
          nodeTypesById.get(edge.target) === 'metadataForm',
      )
      .map((edge) => edge.target),
  );

  return edges.map((edge) =>
    applySemanticEdgeStyle(
      edge,
      nodes,
      nodeTypesById.get(edge.source) === 'profileSearch' &&
        coscineFormIds.has(edge.target),
    ),
  );
}

function protectCoscineMetadataConnections(changes, edges, nodes) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
  const removedEdgeIds = new Set(
    changes.filter((change) => change.type === 'remove').map((change) => change.id),
  );
  let rejectedRemoval = false;

  const allowedChanges = changes.filter((change) => {
    if (change.type !== 'remove') return true;

    const edge = edgeById.get(change.id);
    if (!edge) return true;

    const sourceType = nodeTypesById.get(edge.source);
    const targetType = nodeTypesById.get(edge.target);
    const coscineMetadataConnection =
      (sourceType === 'coscine' && targetType === 'metadataForm') ||
      (sourceType === 'metadataForm' && targetType === 'coscine');

    if (!coscineMetadataConnection) {
      return true;
    }

    const coscineNodeId = sourceType === 'coscine' ? edge.source : edge.target;

    const coscineIsStillUsed = edges.some(
      (candidate) =>
        !removedEdgeIds.has(candidate.id) &&
        candidate.target === coscineNodeId &&
        nodeTypesById.get(candidate.source) === 'roCrate',
    );

    if (coscineIsStillUsed) {
      rejectedRemoval = true;
      return false;
    }

    return true;
  });

  return { allowedChanges, rejectedRemoval };
}

function createWorkflowTemplate(templateType, language) {
  const nodes = [
    {
      id: 'template-tabular',
      type: 'tabularFile',
      position: { x: 520, y: 450 },
      data: {
        label: 'Tabular file 1',
        language,
        hasHeader: true,
        transpose: false,
      },
    },
    {
      id: 'template-preview',
      type: 'previewTabular',
      position: { x: 520, y: 60 },
      data: { label: 'Preview Tabular Data 1', language },
    },
    {
      id: 'template-columns',
      type: 'columnDescription',
      position: { x: 1080, y: 60 },
      data: { label: 'Column Descriptions 1', language, fields: [] },
    },
    {
      id: 'template-quantity-kinds',
      type: 'quantityKind',
      position: { x: 40, y: 760 },
      data: { label: 'Quantity Kinds 1', language },
    },
    {
      id: 'template-units',
      type: 'unit',
      position: { x: 520, y: 760 },
      data: { label: 'Units 1', language },
    },
    {
      id: 'template-terminology',
      type: 'terminology',
      position: { x: 40, y: 40 },
      data: { label: 'Terminology Service 1', language },
    },
    {
      id: 'template-metadata-form',
      type: 'metadataForm',
      position: { x: 1480, y: 760 },
      data: { label: 'Metadata Form 1', language },
    },
    {
      id: 'template-ro-crate',
      type: 'roCrate',
      // Column Descriptions can expand to 1100px while its review workspace is open.
      position: { x: 2320, y: 100 },
      data: { label: 'RO-Crate 1', language },
    },
  ];
  const edges = [
    { id: 'template-file-preview', source: 'template-tabular', target: 'template-preview' },
    { id: 'template-file-columns', source: 'template-tabular', target: 'template-columns' },
    { id: 'template-file-crate', source: 'template-tabular', target: 'template-ro-crate' },
    { id: 'template-columns-crate', source: 'template-columns', target: 'template-ro-crate' },
    {
      id: 'template-quantity-units',
      source: 'template-quantity-kinds',
      target: 'template-units',
    },
  ];

  if (templateType === 'coscine') {
    nodes.push({
      id: 'template-coscine',
      type: 'coscine',
      position: { x: 2400, y: 760 },
      data: { label: 'Coscine Upload 1', language },
    });
    edges.push(
      {
        id: 'template-crate-coscine',
        source: 'template-ro-crate',
        target: 'template-coscine',
      },
      {
        id: 'template-coscine-form',
        source: 'template-coscine',
        target: 'template-metadata-form',
      },
      {
        id: 'template-form-coscine',
        source: 'template-metadata-form',
        target: 'template-coscine',
      },
    );
  } else {
    nodes.push({
      id: 'template-profile-search',
      type: 'profileSearch',
      position: { x: 1000, y: 760 },
      data: { label: 'Metadata Profile Search 1', language },
    });
    edges.push(
      {
        id: 'template-profile-form',
        source: 'template-profile-search',
        target: 'template-metadata-form',
      },
      {
        id: 'template-form-crate',
        source: 'template-metadata-form',
        target: 'template-ro-crate',
      },
    );
  }

  return { nodes, edges: styleWorkflowEdges(edges, nodes) };
}

const defaultStartupWorkflow = createWorkflowTemplate('coscine', 'en');

const nodeTemplates = [
  { type: 'tabularFile', label: 'Tabular file', icon: tabularFileIcon, group: 'input' },
  { type: 'coscineDownload', label: 'Coscine Download', icon: coscineLogo, group: 'input' },
  { type: 'previewTabular', label: 'Preview Tabular Data', icon: spreadsheetIcon, group: 'output' },
  { type: 'columnDescription', label: 'Column Descriptions', icon: tabularSchemaIcon, group: 'processing' },
  { type: 'terminology', label: 'Terminology Service', icon: TERMINOLOGY_LOGO_URL, group: 'input' },
  {
    type: 'quantityKindAndUnit',
    label: 'Quantity Kinds + Units',
    icon: qudtAvatar,
    group: 'input',
  },
  { type: 'profileSearch', label: 'Metadata Profile Search', icon: aimsIcon, group: 'input' },
  { type: 'metadataForm', label: 'Metadata Form', icon: metadataFormIcon, group: 'processing' },
  { type: 'roCrate', label: 'RO-Crate', icon: roCrateLogo, group: 'output' },
  { type: 'coscine', label: 'Coscine Upload', icon: coscineLogo, group: 'output' },
  { type: 'pythonScript', label: 'Python script', icon: pythonLogo, group: 'output' },
  { type: 'n8nCommunity', label: 'n8n community node', icon: n8nCommunityIcon, group: 'processing' },
];

/**
 * Creates editable column-description rows from spreadsheet headers while
 * preserving any descriptions and units already entered for unchanged headers.
 */
function buildColumnDescriptionFields(headers, previousFields = [], columnNotes = []) {
  const usedPreviousIndexes = new Set();

  return headers.map((header, index) => {
    let previousIndex = previousFields[index]?.header === header && !usedPreviousIndexes.has(index)
      ? index
      : -1;
    if (previousIndex < 0) {
      previousIndex = previousFields.findIndex((field, candidateIndex) =>
        field.header === header && !usedPreviousIndexes.has(candidateIndex));
    }
    if (previousIndex >= 0) usedPreviousIndexes.add(previousIndex);
    const existing = previousFields[previousIndex];

    return {
      header,
      notes: columnNotes[index] || '',
      description: existing?.description ?? '',
      descriptionUri: existing?.descriptionUri ?? '',
      descriptionLanguage: existing?.descriptionLanguage ?? '',
      unit: existing?.unit ?? '',
      unitUri: existing?.unitUri ?? '',
      unitLanguage: existing?.unitLanguage ?? '',
    };
  });
}

function buildNodeTypeCounts(nodes) {
  return nodes.reduce((counts, node) => {
    counts[node.type] = (counts[node.type] ?? 0) + 1;
    return counts;
  }, {});
}

/**
 * Propagates tabular payloads through outgoing edges. Downstream nodes receive
 * only the fields they need, keeping node-specific state isolated in data.
 */
function recalculateFlows(nodes, edges, tabularMemory) {
  const outgoingEdgesBySource = new Map();

  for (const edge of edges) {
    const outgoing = outgoingEdgesBySource.get(edge.source);
    if (outgoing) {
      outgoing.push(edge.target);
    } else {
      outgoingEdgesBySource.set(edge.source, [edge.target]);
    }
  }

  const payloadByNodeId = new Map();
  const queue = [];
  const visited = new Set();

  for (const node of nodes) {
    if (!['tabularFile', 'coscineDownload'].includes(node.type)) {
      continue;
    }

    const preview = tabularMemory.get(node.id);
    if (!preview) {
      continue;
    }

    const sourcePayload = { ...preview, sourceIdentity: `${node.id}:${node.data.fileName || ''}` };
    payloadByNodeId.set(node.id, sourcePayload);
    queue.push({ nodeId: node.id, payload: sourcePayload });
  }

  while (queue.length > 0) {
    const next = queue.shift();

    if (!next || visited.has(next.nodeId)) {
      continue;
    }

    visited.add(next.nodeId);
    const targets = outgoingEdgesBySource.get(next.nodeId) ?? [];

    for (const targetId of targets) {
      if (payloadByNodeId.has(targetId)) {
        continue;
      }

      payloadByNodeId.set(targetId, next.payload);
      queue.push({ nodeId: targetId, payload: next.payload });
    }
  }

  return nodes.map((node) => {
    const payload = payloadByNodeId.get(node.id);

    if (node.type === 'previewTabular') {
      return payload
        ? {
            ...node,
            data: {
              ...node.data,
              headers: payload.headers,
              rows: payload.rows,
              file: payload.file ?? null,
              locator: payload.locator ?? null,
            },
          }
        : {
            ...node,
            data: {
              ...node.data,
              headers: [],
              rows: [],
              file: null,
              locator: null,
            },
          };
    }

    if (node.type === 'columnDescription' || node.type === 'headerSchema') {
      return payload
        ? {
            ...node,
            data: {
              ...node.data,
              fields: buildColumnDescriptionFields(payload.headers, node.data.fields, payload.columnNotes),
              rows: payload.rows,
              file: payload.file ?? null,
              locator: payload.locator ?? null,
              sheetName: payload.sheetName,
              workbookKey: `${payload.sourceIdentity}:${payload.sheetName}:${payload.headers.join('|')}:${(payload.columnNotes || []).join('|')}`,
            },
          }
        : {
            ...node,
            data: {
              ...node.data,
              fields: [],
              rows: [],
              file: null,
              locator: null,
              sheetName: '',
              workbookKey: '',
            },
          };
    }

    if (node.type === 'roCrate') {
      return {
        ...node,
        data: {
          ...node.data,
          sheets: payload?.sheets ?? [],
          sourceFile: payload?.sourceFile ?? null,
          file: payload?.file ?? null,
          locator: payload?.locator ?? null,
          selectedSheetName: payload?.sheetName ?? '',
        },
      };
    }

    return node;
  });
}

function getConnectedMetadataFormIds(nodes, edges, profileSearchNodeId) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const metadataFormIds = new Set();

  for (const edge of edges) {
    const sourceIsProfileSearch = edge.source === profileSearchNodeId;
    const targetIsProfileSearch = edge.target === profileSearchNodeId;

    if (!sourceIsProfileSearch && !targetIsProfileSearch) {
      continue;
    }

    const connectedNodeId = sourceIsProfileSearch ? edge.target : edge.source;

    if (nodeTypesById.get(connectedNodeId) === 'metadataForm') {
      metadataFormIds.add(connectedNodeId);
    }
  }

  return [...metadataFormIds];
}

/**
 * Applies the selected Quantity Kind as a filter for connected Unit nodes.
 */
function propagateQuantityKindToUnits(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const nodeDataById = new Map(nodes.map((node) => [node.id, node.data]));
  const quantityKindByUnitId = new Map();

  for (const edge of edges) {
    if (
      nodeTypesById.get(edge.source) === 'quantityKind' &&
      nodeTypesById.get(edge.target) === 'unit'
    ) {
      quantityKindByUnitId.set(
        edge.target,
        nodeDataById.get(edge.source)?.selectedQuantityKind || null,
      );
    }
  }

  return nodes.map((node) => {
    if (node.type !== 'unit') {
      return node;
    }

    const quantityKind = quantityKindByUnitId.get(node.id);

    return {
      ...node,
      data: {
        ...node.data,
        quantityKindFilter: quantityKind?.qk || '',
        quantityKindLabel: quantityKind?.label || '',
      },
    };
  });
}

/**
 * Collects RDF content connected to RO-Crate nodes. The current metadata
 * producers emit Turtle, but the RO-Crate node keeps the existing jsonLdContent
 * property name because the export template expects that shape.
 */
function propagateROCrateInputs(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const nodeDataById = new Map(nodes.map((node) => [node.id, node.data]));
  const rdfSourcesByNodeId = new Map();
  const columnDescriptionsByNodeId = new Map();

  for (const edge of edges) {
    if (nodeTypesById.get(edge.target) !== 'roCrate') {
      continue;
    }

    const sourceType = nodeTypesById.get(edge.source);
    const sourceData = nodeDataById.get(edge.source) ?? {};
    const producesRdf = ['metadataForm', 'columnDescription', 'headerSchema'].includes(sourceType)
      || (sourceType === 'tabularFile' && sourceData.convertDataToRdf === true);

    if (!producesRdf) {
      continue;
    }

    const rdfContent = ['metadataForm', 'columnDescription', 'headerSchema'].includes(sourceType)
      ? sourceData.serializedRdf
      : sourceData.serializedDataRdf;
    const defaultLabel = {
      metadataForm: 'Metadata Form',
      columnDescription: 'Column Descriptions',
      headerSchema: 'Column Descriptions',
      tabularFile: 'Tabular file',
    }[sourceType];
    const sources = rdfSourcesByNodeId.get(edge.target) ?? new Map();
    sources.set(edge.source, {
      label: sourceData.label || defaultLabel,
      content: rdfContent?.trim() ? rdfContent : '',
    });
    rdfSourcesByNodeId.set(edge.target, sources);

    if (
      ['columnDescription', 'headerSchema'].includes(sourceType) &&
      Array.isArray(sourceData.fields)
    ) {
      columnDescriptionsByNodeId.set(edge.target, sourceData.fields);
    }
  }

  return nodes.map((node) => {
    if (node.type !== 'roCrate') {
      return node;
    }

    const rdfSources = [...(rdfSourcesByNodeId.get(node.id)?.values() ?? [])];

    return {
      ...node,
      data: {
        ...node.data,
        jsonLdContent: {
          jsonLd: rdfSources.map((source) => source.content).filter(Boolean).join('\n\n'),
        },
        pendingRdfInputs: rdfSources
          .filter((source) => !source.content)
          .map((source) => source.label),
        csvwColumnDescriptions: columnDescriptionsByNodeId.get(node.id) ?? [],
      },
    };
  });
}

/**
 * Passes the prepared RO-Crate inputs to connected Coscine nodes. The Coscine
 * node builds the ZIP only when the user starts an upload.
 */
function propagateCoscineInputs(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const nodeDataById = new Map(nodes.map((node) => [node.id, node.data]));
  const roCrateInputByCoscineId = new Map();
  const metadataInputsByCoscineId = new Map();

  for (const edge of edges) {
    const sourceType = nodeTypesById.get(edge.source);
    const targetType = nodeTypesById.get(edge.target);

    if (sourceType === 'roCrate' && targetType === 'coscine') {
      const sourceData = nodeDataById.get(edge.source) ?? {};
      roCrateInputByCoscineId.set(edge.target, {
        jsonLdContent: sourceData.jsonLdContent,
        sheets: sourceData.sheets ?? [],
        columnDescriptions: sourceData.csvwColumnDescriptions ?? [],
        sourceFile: sourceData.sourceFile ?? null,
        selectedSheetName: sourceData.selectedSheetName ?? '',
        datasetLicense: sourceData.datasetLicense ?? '',
      });
    }

    if (sourceType === 'metadataForm' && targetType === 'coscine') {
      const serializedRdf = nodeDataById.get(edge.source)?.serializedRdf || '';

      if (serializedRdf) {
        const existingInputs = metadataInputsByCoscineId.get(edge.target) ?? [];
        metadataInputsByCoscineId.set(edge.target, [...existingInputs, serializedRdf]);
      }
    }
  }

  // Older saved layouts used the profile edge in both directions. Keep them
  // functional until the workflow is reconnected and gains the explicit
  // Metadata Form -> Coscine edge.
  for (const edge of edges) {
    if (
      nodeTypesById.get(edge.source) === 'coscine' &&
      nodeTypesById.get(edge.target) === 'metadataForm' &&
      !metadataInputsByCoscineId.has(edge.source)
    ) {
      const serializedRdf = nodeDataById.get(edge.target)?.serializedRdf || '';

      if (serializedRdf) {
        const existingInputs = metadataInputsByCoscineId.get(edge.source) ?? [];
        metadataInputsByCoscineId.set(edge.source, [...existingInputs, serializedRdf]);
      }
    }
  }

  return nodes.map((node) => {
    if (node.type !== 'coscine') {
      return node;
    }

    return {
      ...node,
      data: {
        ...node.data,
        roCrateInput: roCrateInputByCoscineId.has(node.id)
          ? {
              ...roCrateInputByCoscineId.get(node.id),
              metadataContent: (metadataInputsByCoscineId.get(node.id) ?? []).join('\n\n'),
            }
          : null,
      },
    };
  });
}

/**
 * Sends the selected Coscine resource's application-profile form to connected
 * Metadata Form nodes while preserving forms selected through AIMS.
 */
function propagateCoscineApplicationProfiles(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const nodeDataById = new Map(nodes.map((node) => [node.id, node.data]));
  const profileByMetadataFormId = new Map();

  for (const edge of edges) {
    if (
      nodeTypesById.get(edge.source) !== 'coscine' ||
      nodeTypesById.get(edge.target) !== 'metadataForm'
    ) {
      continue;
    }

    const profile = nodeDataById.get(edge.source)?.coscineApplicationProfile;

    if (profile?.shapes) {
      profileByMetadataFormId.set(edge.target, profile);
    }
  }

  return nodes.map((node) => {
    if (node.type !== 'metadataForm') {
      return node;
    }

    const profile = profileByMetadataFormId.get(node.id);

    if (profile) {
      return {
        ...node,
        data: {
          ...node.data,
          shapes: profile.shapes,
          shapesKey: profile.shapesKey,
          profileName: profile.name,
          profileBaseUri: profile.baseUri,
          shapesSource: 'coscine',
          coscineResourceId: profile.resourceId,
          coscineResourceName: profile.resourceName,
        },
      };
    }

    if (node.data.shapesSource !== 'coscine') {
      return node;
    }

    const {
      coscineResourceId,
      coscineResourceName,
      profileBaseUri,
      profileName,
      shapes,
      shapesKey,
      shapesSource,
      ...remainingData
    } = node.data;

    return {
      ...node,
      data: remainingData,
    };
  });
}

/**
 * Marks Column Description nodes that are connected to a Terminology Service
 * or Units node. The node uses these flags to enable per-column autocomplete
 * (terminology concepts and QUDT units) next to the existing drag-and-drop.
 */
function annotateColumnDescriptionServiceInputs(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const nodeDataById = new Map(nodes.map((node) => [node.id, node.data]));
  const terminologyColumnNodeIds = new Set();
  const unitInputByColumnNodeId = new Map();

  for (const edge of edges) {
    const sourceType = nodeTypesById.get(edge.source);
    const targetType = nodeTypesById.get(edge.target);

    if (targetType !== 'columnDescription' && targetType !== 'headerSchema') {
      continue;
    }

    if (sourceType === 'terminology') {
      terminologyColumnNodeIds.add(edge.target);
    }

    if (sourceType === 'unit') {
      const sourceData = nodeDataById.get(edge.source) ?? {};
      unitInputByColumnNodeId.set(edge.target, {
        quantityKindFilter: sourceData.quantityKindFilter || '',
        quantityKindLabel: sourceData.quantityKindLabel || '',
      });
    }
  }

  return nodes.map((node) => {
    if (node.type !== 'columnDescription' && node.type !== 'headerSchema') {
      return node;
    }

    return {
      ...node,
      data: {
        ...node.data,
        terminologyInput: terminologyColumnNodeIds.has(node.id),
        selectedVocabularyId: '',
        unitInput: unitInputByColumnNodeId.get(node.id) ?? null,
      },
    };
  });
}

function propagateProfileSearchValidity(nodes, edges) {
  const nodeTypesById = new Map(nodes.map((node) => [node.id, node.type]));
  const coscineFormIds = new Set(
    edges
      .filter(
        (edge) =>
          nodeTypesById.get(edge.source) === 'coscine' &&
          nodeTypesById.get(edge.target) === 'metadataForm',
      )
      .map((edge) => edge.target),
  );

  return nodes.map((node) => {
    if (node.type !== 'profileSearch') return node;

    const invalidated = edges.some(
      (edge) => edge.source === node.id && coscineFormIds.has(edge.target),
    );

    return {
      ...node,
      data: {
        ...node.data,
        invalidated,
      },
    };
  });
}

/**
 * Central recomputation pipeline for derived node data. Call this after any
 * node or edge change that may affect previews, RDF, units, or RO-Crate inputs.
 */
function deriveNodeData(nodes, edges, tabularMemory) {
  const flowNodes = recalculateFlows(nodes, edges, tabularMemory);
  const nodesWithUnits = propagateQuantityKindToUnits(flowNodes, edges);
  const nodesWithServiceInputs = annotateColumnDescriptionServiceInputs(nodesWithUnits, edges);
  const nodesWithROCrate = propagateROCrateInputs(nodesWithServiceInputs, edges);
  const nodesWithCoscineInputs = propagateCoscineInputs(nodesWithROCrate, edges);
  const nodesWithCoscineProfiles = propagateCoscineApplicationProfiles(
    nodesWithCoscineInputs,
    edges,
  );
  const nodesWithProfileValidity = propagateProfileSearchValidity(
    nodesWithCoscineProfiles,
    edges,
  );
  return annotateMetadataFormProfileInputs(nodesWithProfileValidity, edges);
}


export function createWorkflowController({ viewport, publish }) {
  const startupWorkflow = defaultStartupWorkflow;
  let nodes = startupWorkflow.nodes;
  let edges = startupWorkflow.edges;
  let globalLanguage = 'en';
  let fitRequest = { id: 0, nodeIds: nodes.map((node) => node.id) };
  let connectionNotice = null;
  const flowViewport = viewport;
  const handlers = {};
  // Files stay in memory and never enter workflow JSON or a remote code runner.
  const coscineFiles = new Map();
  const state = shallowRef(null);
  let emit = () => {};
  const setNodes = (updater) => {
    const nextNodes = typeof updater === 'function' ? updater(nodes) : updater;
    if (nextNodes === nodes) return;
    nodes = nextNodes;
    nodesRef.current = nodes;
    emit();
  };
  const setEdges = (updater) => {
    const nextEdges = typeof updater === 'function' ? updater(edges) : updater;
    if (nextEdges === edges) return;
    edges = nextEdges;
    edgesRef.current = edges;
    emit();
  };
  const setGlobalLanguage = (language) => { globalLanguage = language; emit(); };
  const setFitRequest = (updater) => { fitRequest = typeof updater === 'function' ? updater(fitRequest) : updater; emit(); };
  let noticeTimer;
  const setConnectionNotice = (notice) => {
    connectionNotice = notice;
    clearTimeout(noticeTimer);
    if (notice) noticeTimer = setTimeout(() => setConnectionNotice(null), 7000);
    emit();
  };
  let positionFrame = 0;
  const pendingPositions = new Map();
  const applyNodeChanges = (changes) => {
    setNodes((current) => changes.reduce((next, change) => {
      if (change.type === 'remove') return next.filter((node) => node.id !== change.id);
      if (change.type === 'select') {
        if (!next.some((node) => node.id === change.id && node.selected !== change.selected)) return next;
        return next.map((node) => node.id === change.id ? { ...node, selected: change.selected } : node);
      }
      if (change.type === 'position') {
        let changed = false;
        const updated = next.map((node) => {
          if (node.id !== change.id) return node;
          const position = change.position ?? node.position;
          if (position.x === node.position.x && position.y === node.position.y && node.dragging === change.dragging) return node;
          changed = true;
          return { ...node, position, dragging: change.dragging };
        });
        return changed ? updated : next;
      }
      return next;
    }, current));
  };
  const flushPositions = () => {
    positionFrame = 0;
    if (!pendingPositions.size) return;
    const changes = [...pendingPositions.values()];
    pendingPositions.clear();
    applyNodeChanges(changes);
  };
  const onNodesChange = (changes) => {
    const immediate = [];
    for (const change of changes) {
      if (change.type === 'position' && change.dragging) pendingPositions.set(change.id, change);
      else immediate.push(change);
    }
    if (immediate.some((change) => change.type === 'position' || change.type === 'remove')) {
      if (positionFrame) cancelAnimationFrame(positionFrame);
      flushPositions();
    }
    if (immediate.length) applyNodeChanges(immediate);
    if (pendingPositions.size && !positionFrame) positionFrame = requestAnimationFrame(flushPositions);
  };
const nodeIdCountRef = {
  current: startupWorkflow.nodes.length
};

const nodeTypeCountsRef = {
  current: buildNodeTypeCounts(startupWorkflow.nodes)
};

const nodesRef = {
  current: nodes
};

const edgesRef = {
  current: edges
};

const tabularMemoryRef = {
  current: new Map()
};

const tabularBuffersRef = {
  current: new Map()
};

const tabularRdfConversionsRef = {
  current: new Map()
};

const columnDescriptionRdfTimersRef = {
  current: new Map()
};

const profileDefinitionRequestsRef = {
  current: new Map()
};

const pythonRunsRef = {
  current: new Map()
};

const n8nRunsRef = {
  current: new Map()
};

const pythonFingerprintsRef = {
  current: new Map()
};

const startTabularRdfConversion = (nodeId, sheets) => {
  tabularRdfConversionsRef.current.get(nodeId)?.abort();
  const controller = new AbortController();
  const conversionId = `${Date.now()}-${Math.random()}`;
  tabularRdfConversionsRef.current.set(nodeId, controller);
  const updateConversionData = (conversionData, derive = false) => {
    if (tabularRdfConversionsRef.current.get(nodeId) !== controller) {
      return;
    }
    setNodes(currentNodes => {
      const updatedNodes = currentNodes.map(node => node.id === nodeId && (!node.data.rdfConversionId || node.data.rdfConversionId === conversionId) ? {
        ...node,
        data: {
          ...node.data,
          rdfConversionId: conversionId,
          ...conversionData
        }
      } : node);
      const nextNodes = derive ? deriveNodeData(updatedNodes, edgesRef.current, tabularMemoryRef.current) : updatedNodes;
      nodesRef.current = nextNodes;
      return nextNodes;
    });
  };
  updateConversionData({
    rdfConversionState: 'running',
    rdfConversionProgress: 0,
    rdfConversionError: ''
  });
  serializeTabularDataInWorker(sheets, {
    signal: controller.signal,
    onProgress: ({
      percent
    }) => {
      updateConversionData({
        rdfConversionProgress: percent
      });
    }
  }).then(serializedDataRdf => {
    updateConversionData({
      serializedDataRdf,
      rdfConversionState: 'complete',
      rdfConversionProgress: 100,
      rdfConversionError: ''
    }, true);
  }).catch(error => {
    if (error?.name !== 'AbortError') {
      updateConversionData({
        serializedDataRdf: '',
        rdfConversionState: 'error',
        rdfConversionError: error?.message || 'Could not convert the tabular data to RDF.'
      });
    }
  }).finally(() => {
    if (tabularRdfConversionsRef.current.get(nodeId) === controller) {
      tabularRdfConversionsRef.current.delete(nodeId);
    }
  });
};

const onColumnDescriptionFieldsChange = (nodeId, fields) => {
  setNodes(currentNodes => {
    const nodesWithFields = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        fields
      }
    } : node);
    nodesRef.current = nodesWithFields;
    return nodesWithFields;
  });
  window.clearTimeout(columnDescriptionRdfTimersRef.current.get(nodeId));
  const timeoutId = window.setTimeout(() => {
    columnDescriptionRdfTimersRef.current.delete(nodeId);
    setNodes(currentNodes => {
      const currentNode = currentNodes.find(node => node.id === nodeId);
      if (!currentNode) {
        return currentNodes;
      }
      const serializedRdf = serializeColumnDescriptionsToTurtle(currentNode.data.fields);
      const nodesWithRdf = currentNodes.map(node => node.id === nodeId ? {
        ...node,
        data: {
          ...node.data,
          serializedRdf
        }
      } : node);
      const nextNodes = deriveNodeData(nodesWithRdf, edgesRef.current, tabularMemoryRef.current);
      nodesRef.current = nextNodes;
      return nextNodes;
    });
  }, columnDescriptionRdfDebounceMs);
  columnDescriptionRdfTimersRef.current.set(nodeId, timeoutId);
};

const onTabularLoaded = (nodeId, fileName, buffer, hasHeader, transpose, manualTranspose = false, manualHeader = false) => {
  tabularRdfConversionsRef.current.get(nodeId)?.abort();
  tabularRdfConversionsRef.current.delete(nodeId);
  const preview = parseTabularWorkbook(buffer, 5, hasHeader, transpose);
  const sourceNode = nodesRef.current.find(node => node.id === nodeId);
  const shouldConvertToRdf = sourceNode?.data.convertDataToRdf === true;
  const sourceFile = /\.(xls|xlsx|xlsm|xlsb)$/i.test(fileName) ? {
    fileName,
    content: buffer
  } : null;
  tabularMemoryRef.current.set(nodeId, {
    ...preview,
    sourceFile
  });
  tabularBuffersRef.current.set(nodeId, {
    fileName,
    buffer
  });
  setNodes(currentNodes => {
    const nextNodes = deriveNodeData(currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        fileName,
        hasHeader: preview.hasHeader,
        hasHeaderManuallySet: manualHeader || sourceNode?.data.hasHeaderManuallySet === true,
        transpose: preview.transpose,
        transposeManuallySet: manualTranspose || sourceNode?.data.transposeManuallySet === true,
        rowCount: preview.rowCount,
        parameterRowCount: preview.parameterRowCount,
        layoutNote: preview.layoutNote,
        sheetName: preview.sheetName,
        serializedDataRdf: '',
        rdfConversionId: '',
        rdfConversionState: shouldConvertToRdf ? 'queued' : '',
        rdfConversionProgress: 0,
        rdfConversionError: ''
      }
    } : node), edgesRef.current, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
  if (shouldConvertToRdf) {
    startTabularRdfConversion(nodeId, preview.sheets);
  }
};

const onCoscineDownloadSelection = (nodeId, locator) => {
  coscineFiles.delete(nodeId);
  tabularMemoryRef.current.delete(nodeId);
  setNodes(currentNodes => deriveNodeData(currentNodes.map(node => node.id === nodeId ? {
    ...node,
    data: { ...node.data, locator, file: null, fileName: '', fileSize: undefined,
      downloadStatus: 'idle', downloadError: '' }
  } : node), edgesRef.current, tabularMemoryRef.current));
};

const onCoscineDownloadReady = async (nodeId, locator, file) => {
  const current = nodesRef.current.find(node => node.id === nodeId);
  if (!current || JSON.stringify(current.data.locator) !== JSON.stringify(locator)) return;
  coscineFiles.set(nodeId, file);
  tabularMemoryRef.current.set(nodeId, { headers: [], rows: [], file, locator });
  if (/\.(csv|tsv|txt|xls|xlsx|xlsm|xlsb|ods|html|htm)$/i.test(file.name)) {
    try {
      const buffer = await file.arrayBuffer();
      if (coscineFiles.get(nodeId) !== file) return;
      tabularMemoryRef.current.set(nodeId, { ...parseTabularWorkbook(buffer, 5), sourceFile: null, file, locator });
    } catch { tabularMemoryRef.current.set(nodeId, { headers: [], rows: [], file, locator }); }
  }
  if (coscineFiles.get(nodeId) !== file) return;
  setNodes(currentNodes => deriveNodeData(currentNodes.map(node => node.id === nodeId ? {
    ...node,
    data: { ...node.data, file, fileName: file.name, fileSize: file.size, mediaType: file.type,
      downloadStatus: 'ready', downloadError: '' }
  } : node), edgesRef.current, tabularMemoryRef.current));
};

const onCoscineDownloadError = (nodeId, locator, message) => {
  const current = nodesRef.current.find(node => node.id === nodeId);
  if (!current || JSON.stringify(current.data.locator) !== JSON.stringify(locator)) return;
  coscineFiles.delete(nodeId);
  tabularMemoryRef.current.delete(nodeId);
  setNodes(currentNodes => deriveNodeData(currentNodes.map(node => node.id === nodeId ? {
    ...node, data: { ...node.data, file: null, fileName: '', downloadStatus: 'error', downloadError: message }
  } : node), edgesRef.current, tabularMemoryRef.current));
};

const onTabularHasHeaderChange = (nodeId, hasHeader) => {
  const loadedFile = tabularBuffersRef.current.get(nodeId);
  if (loadedFile) {
    const node = nodesRef.current.find(candidate => candidate.id === nodeId);
    onTabularLoaded(nodeId, loadedFile.fileName, loadedFile.buffer, hasHeader, node?.data.transpose === true, node?.data.transposeManuallySet === true, true);
    return;
  }
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        hasHeader
      }
    } : node);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onTabularTransposeChange = (nodeId, transpose) => {
  const loadedFile = tabularBuffersRef.current.get(nodeId);
  const node = nodesRef.current.find(candidate => candidate.id === nodeId);
  if (loadedFile) {
    onTabularLoaded(nodeId, loadedFile.fileName, loadedFile.buffer, node?.data.hasHeaderManuallySet ? node?.data.hasHeader === true : undefined, transpose, true);
    return;
  }
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(candidate => candidate.id === nodeId ? {
      ...candidate,
      data: {
        ...candidate.data,
        transpose,
        transposeManuallySet: true
      }
    } : candidate);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onTabularRdfConversionChange = (nodeId, convertDataToRdf) => {
  const preview = tabularMemoryRef.current.get(nodeId);
  tabularRdfConversionsRef.current.get(nodeId)?.abort();
  tabularRdfConversionsRef.current.delete(nodeId);
  setNodes(currentNodes => {
    const updatedNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        convertDataToRdf,
        serializedDataRdf: '',
        rdfConversionId: '',
        rdfConversionState: convertDataToRdf && preview ? 'queued' : '',
        rdfConversionProgress: 0,
        rdfConversionError: ''
      }
    } : node);
    const nextNodes = deriveNodeData(updatedNodes, edgesRef.current, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
  if (convertDataToRdf && preview) {
    startTabularRdfConversion(nodeId, preview.sheets);
  }
};

const onProfileSelect = async (profileSearchNodeId, profile) => {
  const profileSearchNode = nodesRef.current.find(node => node.id === profileSearchNodeId);
  if (profileSearchNode?.data.invalidated) {
    throw new Error('This profile link is inactive because Coscine supplies the metadata form profile.');
  }
  const metadataFormIds = getConnectedMetadataFormIds(nodesRef.current, edgesRef.current, profileSearchNodeId);
  if (metadataFormIds.length === 0) {
    throw new Error('Connect this profile search node to a metadata form first.');
  }
  profileDefinitionRequestsRef.current.get(profileSearchNodeId)?.abort();
  const abortController = new AbortController();
  profileDefinitionRequestsRef.current.set(profileSearchNodeId, abortController);
  try {
    const profileDefinition = await fetchAimsApplicationProfileDefinition({
      profile,
      signal: abortController.signal
    });
    if (profileDefinitionRequestsRef.current.get(profileSearchNodeId) !== abortController) {
      return;
    }
    const metadataFormIdSet = new Set(metadataFormIds);
    const shapesKey = `profile-${profileDefinition.baseUri}-${Date.now()}`;
    setNodes(currentNodes => {
      const nextNodes = currentNodes.map(node => metadataFormIdSet.has(node.id) ? {
        ...node,
        data: {
          ...node.data,
          shapes: profileDefinition.shapes,
          shapesKey,
          profileName: profileDefinition.name,
          profileBaseUri: profileDefinition.baseUri,
          shapesSource: 'aims'
        }
      } : node);
      nodesRef.current = nextNodes;
      return nextNodes;
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      return;
    }
    throw error;
  } finally {
    if (profileDefinitionRequestsRef.current.get(profileSearchNodeId) === abortController) {
      profileDefinitionRequestsRef.current.delete(profileSearchNodeId);
    }
  }
};

const onMetadataRdfChange = (nodeId, serializedRdf) => {
  setNodes(currentNodes => {
    const nodesWithMetadata = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        serializedRdf
      }
    } : node);
    const nextNodes = deriveNodeData(nodesWithMetadata, edgesRef.current, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onCoscineApplicationProfileLoaded = (nodeId, profileDefinition) => {
  setNodes(currentNodes => {
    const nodesWithProfile = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        coscineApplicationProfile: profileDefinition ? {
          ...profileDefinition,
          shapesKey: `coscine-${profileDefinition.baseUri}-${profileDefinition.resourceId}-${Date.now()}`
        } : null
      }
    } : node);
    const nextNodes = deriveNodeData(nodesWithProfile, edgesRef.current, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onCoscineUploadStateChange = (nodeId, uploadState) => {
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        coscineUploadState: uploadState
      }
    } : node);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onDatasetLicenseChange = (nodeId, datasetLicense) => {
  setNodes(currentNodes => {
    const changedNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        datasetLicense
      }
    } : node);
    const nextNodes = deriveNodeData(changedNodes, edgesRef.current, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onQuantityKindSelect = (nodeId, quantityKind) => {
  setNodes(currentNodes => {
    const nodesWithSelection = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        selectedQuantityKind: quantityKind
      }
    } : node);
    const nextNodes = deriveNodeData(nodesWithSelection, edgesRef.current, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onGlobalLanguageChange = language => {
  setGlobalLanguage(language);
  document.documentElement.lang = language;
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(node => ({
      ...node,
      data: {
        ...node.data,
        language
      }
    }));
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const getN8nInputs = nodeId => collectN8nInputs(nodesRef.current, edgesRef.current, nodeId, tabularMemoryRef.current);

const onN8nConfigChange = (nodeId, patch) => {
  n8nRunsRef.current.get(nodeId)?.abort();
  n8nRunsRef.current.delete(nodeId);
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        ...patch,
        ...(patch.communityNodeName !== undefined ? {
          label: patch.communityNodeName.trim() || 'n8n community node'
        } : {}),
        n8nStatus: '',
        n8nError: '',
        n8nOutput: undefined
      }
    } : node);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onN8nRun = async nodeId => {
  const node = nodesRef.current.find(candidate => candidate.id === nodeId);
  if (!node || node.type !== 'n8nCommunity') return;
  const inputs = getN8nInputs(nodeId);
  const controller = new AbortController();
  n8nRunsRef.current.get(nodeId)?.abort();
  n8nRunsRef.current.set(nodeId, controller);
  const patchNode = patch => setNodes(currentNodes => {
    const nextNodes = currentNodes.map(candidate => candidate.id === nodeId ? {
      ...candidate,
      data: {
        ...candidate.data,
        ...patch
      }
    } : candidate);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
  if (Object.keys(inputs).length === 0) {
    patchNode({
      n8nStatus: 'error',
      n8nError: 'Connect an input node before running.',
      n8nOutput: undefined
    });
    n8nRunsRef.current.delete(nodeId);
    return;
  }
  patchNode({
    n8nStatus: 'running',
    n8nError: '',
    n8nOutput: undefined
  });
  try {
    const output = await runN8nNode({
      webhookUrl: node.data.webhookUrl,
      authHeaderName: node.data.authHeaderName,
      authHeaderValue: node.data.authHeaderValue,
      communityNode: {
        name: node.data.communityNodeName,
        package: node.data.communityPackage
      },
      inputs,
      signal: controller.signal
    });
    if (n8nRunsRef.current.get(nodeId) !== controller) return;
    patchNode({
      n8nStatus: 'done',
      n8nError: '',
      n8nOutput: output
    });
  } catch (error) {
    if (n8nRunsRef.current.get(nodeId) !== controller) return;
    if (error?.name !== 'AbortError') {
      patchNode({
        n8nStatus: 'error',
        n8nError: error?.message || 'n8n failed.',
        n8nOutput: undefined
      });
    }
  } finally {
    if (n8nRunsRef.current.get(nodeId) === controller) n8nRunsRef.current.delete(nodeId);
  }
};

const onConnect = connection => {
  let workingNodes = nodesRef.current;
  const nodeTypesById = new Map(workingNodes.map(node => [node.id, node.type]));
  let nextEdges = addEdge(connection, edgesRef.current);
  if (nodeTypesById.get(connection.source) === 'roCrate' && nodeTypesById.get(connection.target) === 'coscine') {
    const connectedFormId = nextEdges.find(edge => edge.target === connection.source && nodeTypesById.get(edge.source) === 'metadataForm')?.source;
    let metadataFormId = connectedFormId || workingNodes.find(node => node.type === 'metadataForm')?.id;
    if (!metadataFormId) {
      nodeIdCountRef.current += 1;
      nodeTypeCountsRef.current.metadataForm = (nodeTypeCountsRef.current.metadataForm ?? 0) + 1;
      metadataFormId = `node-${nodeIdCountRef.current}`;
      const coscineNode = workingNodes.find(node => node.id === connection.target);
      workingNodes = [...workingNodes, {
        id: metadataFormId,
        type: 'metadataForm',
        position: {
          x: (coscineNode?.position.x ?? 0) + 420,
          y: coscineNode?.position.y ?? 0
        },
        data: {
          label: `Metadata Form ${nodeTypeCountsRef.current.metadataForm}`,
          language: globalLanguage
        }
      }];
      nodeTypesById.set(metadataFormId, 'metadataForm');
    }
    const alreadyConnected = nextEdges.some(edge => edge.source === connection.target && edge.target === metadataFormId);
    if (metadataFormId && !alreadyConnected) {
      nextEdges = addEdge({
        id: `auto-${connection.target}-${metadataFormId}`,
        source: connection.target,
        target: metadataFormId
      }, nextEdges);
    }
    const metadataFeedsCoscine = nextEdges.some(edge => edge.source === metadataFormId && edge.target === connection.target);
    if (metadataFormId && !metadataFeedsCoscine) {
      nextEdges = addEdge({
        id: `auto-${metadataFormId}-${connection.target}`,
        source: metadataFormId,
        target: connection.target
      }, nextEdges);
    }
  }
  nextEdges = styleWorkflowEdges(nextEdges, workingNodes);
  const nextNodes = deriveNodeData(workingNodes, nextEdges, tabularMemoryRef.current);
  nodesRef.current = nextNodes;
  edgesRef.current = nextEdges;
  setNodes(nextNodes);
  setEdges(nextEdges);
};

const isValidConnection = connection => isSupportedConnection(connection, nodesRef.current, edgesRef.current);

const onEdgesChange = changes => {
  if (changes.every((change) => change.type === 'select')) {
    setEdges(currentEdges => {
      if (!changes.some((change) => currentEdges.some((edge) => edge.id === change.id && edge.selected !== change.selected))) return currentEdges;
      return applyEdgeChanges(changes, currentEdges);
    });
    return;
  }
  const {
    allowedChanges,
    rejectedRemoval
  } = protectCoscineMetadataConnections(changes, edgesRef.current, nodesRef.current);
  if (rejectedRemoval) {
    setConnectionNotice({
      id: Date.now(),
      message: 'Coscine needs its Metadata Form connection while it is connected to an RO-Crate. Disconnect Coscine from the RO-Crate first.'
    });
  }
  setEdges(currentEdges => {
    const nextEdges = styleWorkflowEdges(applyEdgeChanges(allowedChanges, currentEdges), nodesRef.current);
    edgesRef.current = nextEdges;
    setNodes(currentNodes => {
      const nextNodes = deriveNodeData(currentNodes, nextEdges, tabularMemoryRef.current);
      nodesRef.current = nextNodes;
      return nextNodes;
    });
    return nextEdges;
  });
};

const onNodesDelete = deletedNodes => {
  for (const node of deletedNodes) {
    window.clearTimeout(columnDescriptionRdfTimersRef.current.get(node.id));
    columnDescriptionRdfTimersRef.current.delete(node.id);
    tabularRdfConversionsRef.current.get(node.id)?.abort();
    tabularRdfConversionsRef.current.delete(node.id);
    tabularMemoryRef.current.delete(node.id);
    tabularBuffersRef.current.delete(node.id);
    coscineFiles.delete(node.id);
    if (node.type === 'profileSearch') {
      profileDefinitionRequestsRef.current.get(node.id)?.abort();
      profileDefinitionRequestsRef.current.delete(node.id);
    }
    pythonRunsRef.current.get(node.id)?.abort();
    pythonRunsRef.current.delete(node.id);
    pythonFingerprintsRef.current.delete(node.id);
    n8nRunsRef.current.get(node.id)?.abort();
    n8nRunsRef.current.delete(node.id);
  }
};

const addTemplateAtPosition = (template, position) => {
  if (template.type === 'quantityKindAndUnit') {
    const quantityKindCount = (nodeTypeCountsRef.current.quantityKind ?? 0) + 1;
    const unitCount = (nodeTypeCountsRef.current.unit ?? 0) + 1;
    nodeTypeCountsRef.current.quantityKind = quantityKindCount;
    nodeTypeCountsRef.current.unit = unitCount;
    nodeIdCountRef.current += 1;
    const quantityKindId = `node-${nodeIdCountRef.current}`;
    nodeIdCountRef.current += 1;
    const unitId = `node-${nodeIdCountRef.current}`;
    const addedNodes = [{
      id: quantityKindId,
      type: 'quantityKind',
      position,
      data: {
        label: `Quantity Kinds ${quantityKindCount}`,
        language: globalLanguage
      }
    }, {
      id: unitId,
      type: 'unit',
      position: {
        x: position.x + 440,
        y: position.y
      },
      data: {
        label: `Units ${unitCount}`,
        language: globalLanguage
      }
    }];
    const workingNodes = [...nodesRef.current, ...addedNodes];
    const nextEdges = styleWorkflowEdges([...edgesRef.current, {
      id: `auto-${quantityKindId}-${unitId}`,
      source: quantityKindId,
      target: unitId
    }], workingNodes);
    const nextNodes = deriveNodeData(workingNodes, nextEdges, tabularMemoryRef.current);
    nodesRef.current = nextNodes;
    edgesRef.current = nextEdges;
    setNodes(nextNodes);
    setEdges(nextEdges);
    return;
  }
  nodeIdCountRef.current += 1;
  const nextTypeCount = (nodeTypeCountsRef.current[template.type] ?? 0) + 1;
  nodeTypeCountsRef.current[template.type] = nextTypeCount;
  const newNode = {
    id: `node-${nodeIdCountRef.current}`,
    type: template.type,
    position,
    data: {
      label: `${template.label} ${nextTypeCount}`,
      language: globalLanguage
    }
  };
  setNodes(currentNodes => {
    const nextNodes = [...currentNodes, newNode];
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const handleExportWorkflow = () => {
  const payload = {
    ...serializeSelection({
      nodes: nodesRef.current,
      edges: edgesRef.current,
      name: 'workflow'
    }),
    kind: 'workflow'
  };
  downloadJsonFile('tabular-workflow.json', payload);
};

const handleImportFile = async event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file || !flowViewport) {
    return;
  }
  let payload;
  try {
    payload = await readJsonFile(file);
  } catch (error) {
    setConnectionNotice({
      id: Date.now(),
      message: error?.message || 'Import failed.'
    });
    return;
  }
  const result = validateImportPayload(payload, {
    knownTypes: Object.keys(nodeTypes),
    isValidConnection: isSupportedConnection,
    existingNodeIds: nodesRef.current.map(node => node.id),
    untrustedTypes: ['pythonScript']
  });
  if (result.error) {
    setConnectionNotice({
      id: Date.now(),
      message: result.error
    });
    return;
  }
  if (result.nodes.length === 0) {
    setConnectionNotice({
      id: Date.now(),
      message: 'The file contains no nodes with known types. Nothing was imported.'
    });
    return;
  }
  let placedNodes = result.nodes;
  if (payload.kind === 'node' && placedNodes.length === 1) {
    const center = flowViewport.screenToFlowPosition({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2
    });
    placedNodes = placedNodes.map(node => ({
      ...node,
      position: center
    }));
  }
  placedNodes = placedNodes.map(node => {
    if (node.type === 'coscineDownload') return {
      ...node, data: { ...node.data, file: null, fileName: '', fileSize: undefined, mediaType: '',
        downloadStatus: 'idle', downloadError: '' }
    };
    if (node.type === 'coscine' && /^Coscine \d+$/.test(node.data?.label || '')) return {
      ...node, data: { ...node.data, label: node.data.label.replace(/^Coscine /, 'Coscine Upload ') }
    };
    return node;
  });
  const workingNodes = [...nodesRef.current, ...placedNodes];
  const nextEdges = styleWorkflowEdges([...edgesRef.current, ...result.edges], workingNodes);
  const nextNodes = deriveNodeData(workingNodes, nextEdges, tabularMemoryRef.current);
  nodesRef.current = nextNodes;
  edgesRef.current = nextEdges;
  nodeTypeCountsRef.current = buildNodeTypeCounts(nextNodes);
  setNodes(nextNodes);
  setEdges(nextEdges);
  setFitRequest(current => ({
    id: current.id + 1,
    nodeIds: nextNodes.map(node => node.id)
  }));
  const summary = `Imported ${result.nodes.length} node${result.nodes.length === 1 ? '' : 's'} and ${result.edges.length} connection${result.edges.length === 1 ? '' : 's'}.`;
  setConnectionNotice({
    id: Date.now(),
    message: result.warnings.length ? `${summary} ${result.warnings.join(' ')}` : summary
  });
};

/**
 * Runs one Python node on the local server and writes status/output back
 * into its data. Auto-runs are skipped for untrusted (imported) nodes and
 * when the code+inputs fingerprint has not changed, so the effect that
 * triggers them cannot loop.
 */
/**
 * Runs one Python node on the local server and writes status/output back
 * into its data. Auto-runs are skipped for untrusted (imported) nodes and
 * when the code+inputs fingerprint has not changed, so the effect that
 * triggers them cannot loop.
 */

/**
 * Runs one Python node on the local server and writes status/output back
 * into its data. Auto-runs are skipped for untrusted (imported) nodes and
 * when the code+inputs fingerprint has not changed, so the effect that
 * triggers them cannot loop.
 */
/**
 * Runs one Python node on the local server and writes status/output back
 * into its data. Auto-runs are skipped for untrusted (imported) nodes and
 * when the code+inputs fingerprint has not changed, so the effect that
 * triggers them cannot loop.
 */
const runPythonNodeNow = async (nodeId, {
  manual = false
} = {}) => {
  const node = nodesRef.current.find(candidate => candidate.id === nodeId);
  if (!node || node.type !== 'pythonScript') return;
  if (!manual && node.data.trusted === false) return;
  const code = typeof node.data.code === 'string' && node.data.code.trim() ? node.data.code : DEFAULT_PYTHON_NODE_CODE;
  const inputs = collectPythonInputs(nodesRef.current, edgesRef.current, nodeId, tabularMemoryRef.current);
  const config = sanitizeNodeData(node.data);
  delete config.pythonOutput;
  delete config.pythonError;
  delete config.pythonStatus;
  const fingerprint = JSON.stringify({
    code,
    inputs,
    config
  });
  if (!manual && pythonFingerprintsRef.current.get(nodeId) === fingerprint) return;
  pythonFingerprintsRef.current.set(nodeId, fingerprint);
  pythonRunsRef.current.get(nodeId)?.abort();
  const controller = new AbortController();
  pythonRunsRef.current.set(nodeId, controller);
  const patchNode = patch => {
    setNodes(currentNodes => {
      const nextNodes = currentNodes.map(candidate => candidate.id === nodeId ? {
        ...candidate,
        data: {
          ...candidate.data,
          ...patch
        }
      } : candidate);
      nodesRef.current = nextNodes;
      return nextNodes;
    });
  };
  patchNode({
    pythonStatus: 'running',
    pythonError: ''
  });
  try {
    const output = await runPythonNode({
      code,
      inputs,
      data: config,
      signal: controller.signal
    });
    if (pythonRunsRef.current.get(nodeId) !== controller) return;
    patchNode({
      pythonStatus: 'done',
      pythonError: '',
      pythonOutput: sanitizeNodeData(output)
    });
  } catch (error) {
    if (error?.name === 'AbortError') return;
    if (pythonRunsRef.current.get(nodeId) !== controller) return;
    patchNode({
      pythonStatus: 'error',
      pythonError: error?.message || 'The script failed.',
      pythonOutput: undefined
    });
  }
};

const onPythonCodeChange = (nodeId, code) => {
  pythonFingerprintsRef.current.delete(nodeId);
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        code,
        pythonStatus: '',
        pythonError: '',
        pythonOutput: undefined
      }
    } : node);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

const onPythonRun = nodeId => {
  runPythonNodeNow(nodeId, {
    manual: true
  });
};

const onPythonTrust = nodeId => {
  setNodes(currentNodes => {
    const nextNodes = currentNodes.map(node => node.id === nodeId ? {
      ...node,
      data: {
        ...node.data,
        trusted: true
      }
    } : node);
    nodesRef.current = nextNodes;
    return nextNodes;
  });
};

Object.assign(handlers, {
  onCoscineDownloadSelection,
  onCoscineDownloadReady,
  onCoscineDownloadError,
  getCoscineFile: (nodeId) => coscineFiles.get(nodeId) ?? null,
  onTabularLoaded,
  onTabularHasHeaderChange,
  onTabularTransposeChange,
  onTabularRdfConversionChange,
  onColumnDescriptionFieldsChange,
  onMetadataRdfChange,
  onProfileSelect,
  onCoscineApplicationProfileLoaded,
  onCoscineUploadStateChange,
  onDatasetLicenseChange,
  onQuantityKindSelect,
  onPythonCodeChange,
  onPythonRun,
  onPythonTrust,
  onN8nConfigChange,
  onN8nRun,
  getN8nInputs
});

const applyWorkflowTemplate = templateType => {
  const previousNodes = nodesRef.current;

  // Capture the previous workflow's work before the refs are cleared, so
  // it can be carried over into the new template where the node types match.
  const previousTabularNode = previousNodes.find(node => node.type === 'tabularFile' && node.data.fileName) ?? previousNodes.find(node => node.type === 'tabularFile') ?? null;
  const previousTabularBuffer = previousTabularNode ? tabularBuffersRef.current.get(previousTabularNode.id) : undefined;
  const previousTabularPreview = previousTabularNode ? tabularMemoryRef.current.get(previousTabularNode.id) : undefined;
  const previousColumnNode = previousNodes.find(node => ['columnDescription', 'headerSchema'].includes(node.type) && Array.isArray(node.data.fields) && node.data.fields.length > 0);
  const previousColumnRdf = previousColumnNode && columnDescriptionRdfTimersRef.current.has(previousColumnNode.id) ? serializeColumnDescriptionsToTurtle(previousColumnNode.data.fields) : previousColumnNode?.data.serializedRdf ?? '';
  const previousProfileFormNode = previousNodes.find(node => node.type === 'metadataForm' && node.data.shapesSource === 'aims' && node.data.shapes);
  const previousMetadataRdfNode = previousNodes.find(node => node.type === 'metadataForm' && (node.data.serializedRdf ?? '').trim() !== '');
  const previousCoscineProfile = previousNodes.find(node => node.type === 'coscine' && node.data.coscineApplicationProfile)?.data.coscineApplicationProfile;
  const previousQuantityKindNode = previousNodes.find(node => node.type === 'quantityKind' && node.data.selectedQuantityKind);
  const shouldConvertToRdf = previousTabularNode?.data.convertDataToRdf === true;
  for (const controller of tabularRdfConversionsRef.current.values()) {
    controller.abort();
  }
  for (const controller of profileDefinitionRequestsRef.current.values()) {
    controller.abort();
  }
  for (const controller of pythonRunsRef.current.values()) {
    controller.abort();
  }
  for (const controller of n8nRunsRef.current.values()) {
    controller.abort();
  }
  pythonRunsRef.current.clear();
  pythonFingerprintsRef.current.clear();
  n8nRunsRef.current.clear();
  for (const timeoutId of columnDescriptionRdfTimersRef.current.values()) {
    window.clearTimeout(timeoutId);
  }
  tabularRdfConversionsRef.current.clear();
  columnDescriptionRdfTimersRef.current.clear();
  profileDefinitionRequestsRef.current.clear();
  tabularMemoryRef.current.clear();
  tabularBuffersRef.current.clear();
  if (previousTabularBuffer) {
    tabularBuffersRef.current.set('template-tabular', previousTabularBuffer);
  }
  if (previousTabularPreview) {
    tabularMemoryRef.current.set('template-tabular', previousTabularPreview);
  }
  const template = createWorkflowTemplate(templateType, globalLanguage);
  const templateNodesWithCarryOver = template.nodes.map(node => {
    if (node.id === 'template-tabular' && previousTabularNode && previousTabularBuffer) {
      return {
        ...node,
        data: {
          ...node.data,
          fileName: previousTabularNode.data.fileName,
          hasHeader: previousTabularNode.data.hasHeader !== false,
          hasHeaderManuallySet: previousTabularNode.data.hasHeaderManuallySet === true,
          transpose: previousTabularNode.data.transpose === true,
          transposeManuallySet: previousTabularNode.data.transposeManuallySet === true,
          convertDataToRdf: shouldConvertToRdf,
          rowCount: previousTabularNode.data.rowCount,
          parameterRowCount: previousTabularNode.data.parameterRowCount,
          layoutNote: previousTabularNode.data.layoutNote,
          sheetName: previousTabularNode.data.sheetName,
          rdfConversionState: shouldConvertToRdf ? 'queued' : ''
        }
      };
    }
    if (node.id === 'template-columns' && previousColumnNode) {
      return {
        ...node,
        data: {
          ...node.data,
          fields: previousColumnNode.data.fields,
          serializedRdf: previousColumnRdf
        }
      };
    }
    if (node.id === 'template-metadata-form') {
      return {
        ...node,
        data: {
          ...node.data,
          ...(previousMetadataRdfNode ? {
            carriedValuesRdf: previousMetadataRdfNode.data.serializedRdf,
            serializedRdf: previousMetadataRdfNode.data.serializedRdf
          } : {}),
          ...(previousProfileFormNode ? {
            shapes: previousProfileFormNode.data.shapes,
            shapesKey: previousProfileFormNode.data.shapesKey,
            profileName: previousProfileFormNode.data.profileName,
            profileBaseUri: previousProfileFormNode.data.profileBaseUri,
            shapesSource: 'aims'
          } : {})
        }
      };
    }
    if (node.id === 'template-coscine' && previousCoscineProfile) {
      return {
        ...node,
        data: {
          ...node.data,
          coscineApplicationProfile: previousCoscineProfile,
          preselectedResourceKey: `${previousCoscineProfile.projectId}:${previousCoscineProfile.resourceId}`
        }
      };
    }
    if (node.id === 'template-quantity-kinds' && previousQuantityKindNode) {
      return {
        ...node,
        data: {
          ...node.data,
          selectedQuantityKind: previousQuantityKindNode.data.selectedQuantityKind
        }
      };
    }
    return node;
  });
  const nextNodes = deriveNodeData(templateNodesWithCarryOver, template.edges, tabularMemoryRef.current);
  nodeIdCountRef.current = nextNodes.length;
  nodeTypeCountsRef.current = buildNodeTypeCounts(nextNodes);
  nodesRef.current = nextNodes;
  edgesRef.current = template.edges;
  setNodes(nextNodes);
  setEdges(template.edges);
  setConnectionNotice(null);
  setFitRequest(current => ({
    id: current.id + 1,
    nodeIds: nextNodes.map(node => node.id)
  }));
  if (shouldConvertToRdf && previousTabularPreview) {
    startTabularRdfConversion('template-tabular', previousTabularPreview.sheets);
  }
};

const deleteExternalNodes = nodeIds => {
  const removedIds = new Set(nodeIds);
  const removedNodes = nodesRef.current.filter(node => removedIds.has(node.id));
  if (removedNodes.length === 0) return;
  onNodesDelete(removedNodes);
  const nextEdges = edgesRef.current.filter(edge => !removedIds.has(edge.source) && !removedIds.has(edge.target));
  const nextNodes = deriveNodeData(nodesRef.current.filter(node => !removedIds.has(node.id)), nextEdges, tabularMemoryRef.current);
  nodesRef.current = nextNodes;
  edgesRef.current = nextEdges;
  setNodes(nextNodes);
  setEdges(nextEdges);
};

const startEmptyWorkflow = () => {
  deleteExternalNodes(nodesRef.current.map(node => node.id));
  nodeIdCountRef.current = 0;
  nodeTypeCountsRef.current = {};
  setConnectionNotice(null);
};
  const actions = {
    addTemplate: (type, position) => {
      const template = nodeTemplates.find((candidate) => candidate.type === type);
      if (template) addTemplateAtPosition(template, position);
    },
    applyTemplate: applyWorkflowTemplate,
    newWorkflow: startEmptyWorkflow,
    importFile: (file) => handleImportFile({ target: { files: [file], value: '' } }),
    exportWorkflow: handleExportWorkflow,
    setLanguage: onGlobalLanguageChange,
    onNodesChange,
    onEdgesChange,
    onConnect,
    isValidConnection,
    deleteNodes: deleteExternalNodes,
    ...handlers,
  };
  const publishState = () => {
    const snapshot = { nodes, edges, templates: nodeTemplates, language: globalLanguage,
      notice: connectionNotice?.message || '', fitRequest, actions };
    state.value = snapshot;
    publish(snapshot);
  };
  let pendingPublish = false;
  emit = () => {
    if (pendingPublish) return;
    pendingPublish = true;
    queueMicrotask(() => {
      pendingPublish = false;
      publishState();
    });
  };
  let pythonTimer;
  watch(state, () => {
    clearTimeout(pythonTimer);
    const pythonNodes = nodes.filter((node) => node.type === 'pythonScript');
    if (pythonNodes.length) pythonTimer = setTimeout(() => {
      for (const node of pythonNodes) runPythonNodeNow(node.id);
    }, 600);
  });
  onUnmounted(() => {
    if (positionFrame) cancelAnimationFrame(positionFrame);
    clearTimeout(noticeTimer);
    clearTimeout(pythonTimer);
    for (const map of [tabularRdfConversionsRef.current, profileDefinitionRequestsRef.current,
      pythonRunsRef.current, n8nRunsRef.current]) for (const controller of map.values()) controller.abort();
    for (const timer of columnDescriptionRdfTimersRef.current.values()) clearTimeout(timer);
  });
  publishState();
  return { state, actions };
}
