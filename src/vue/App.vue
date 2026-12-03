<script setup>
import { computed, markRaw, nextTick, onBeforeUnmount, provide, ref, shallowRef, watch } from 'vue';
import { VueFlow, Background, Controls } from '@xyflow/vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Toolbar from 'primevue/toolbar';
import NodeHost from './NodeHost.vue';
import { createWorkflowController } from './workflowController.js';
import nfdiLogo from '../assets/nfdi4ing_24.svg';
import rwthLogo from '../assets/rwth_caad_en_schwarz_grau_rgb.svg';
import roCrateIcon from '../assets/RO-Crate.png';
import coscineIcon from '../assets/coscine_rgb.svg';

const flow = ref(null);
const importInput = ref(null);
const paletteQuery = ref('');
const selectedId = ref(null);
const selectedEdgeId = ref(null);
const connectionTargetId = ref('');
const draggingTemplate = ref(false);
const state = shallowRef({ nodes: [], edges: [], templates: [], actions: null, language: 'en', notice: '' });
const copy = computed(() => state.value.language === 'de' ? {
  skip: 'Zum Arbeitsbereich springen',
  newWorkflow: 'Neuer Workflow',
  importWorkflow: 'Workflow importieren',
  exportWorkflow: 'Workflow exportieren',
  roCrateWorkflow: 'RO-Crate-Workflow',
  coscineWorkflow: 'Coscine-Upload-Workflow',
  chooseFile: 'Tabular-Workflow-JSON auswählen',
  filter: 'Workflow-Knoten filtern',
  selectedActions: 'Aktionen für ausgewählten Knoten',
  workflowNode: 'Workflow-Knoten',
  deleteNode: 'Knoten löschen',
  connectTo: 'Verbinden mit',
  chooseNode: 'Knoten auswählen',
  connectNodes: 'Knoten verbinden',
  inputNodes: 'Eingabeknoten',
  processingNodes: 'Verarbeitungsknoten',
  outputNodes: 'Ausgabeknoten',
  noMatches: 'Keine passenden Knoten gefunden.',
} : {
  skip: 'Skip to canvas',
  newWorkflow: 'New workflow',
  importWorkflow: 'Import workflow',
  exportWorkflow: 'Export workflow',
  roCrateWorkflow: 'RO-Crate workflow',
  coscineWorkflow: 'Coscine Upload workflow',
  chooseFile: 'Choose Tabular workflow JSON',
  filter: 'Filter workflow nodes',
  selectedActions: 'Selected node actions',
  workflowNode: 'Workflow node',
  deleteNode: 'Delete node',
  connectTo: 'Connect to',
  chooseNode: 'Choose a node',
  connectNodes: 'Connect nodes',
  inputNodes: 'Input nodes',
  processingNodes: 'Processing nodes',
  outputNodes: 'Output nodes',
  noMatches: 'No nodes match your search.',
});
const nodeTypes = Object.fromEntries([
  'tabularFile', 'coscineDownload', 'previewTabular', 'columnDescription', 'headerSchema', 'metadataForm',
  'profileSearch', 'quantityKind', 'unit', 'terminology', 'roCrate', 'coscine',
  'pythonScript', 'n8nCommunity',
].map((type) => [type, markRaw(NodeHost)]));

createWorkflowController({
  viewport: {
    fitView: (options) => flow.value?.fitView?.(options),
    screenToFlowPosition: (point) => flow.value?.screenToFlowPosition?.(point) ?? point,
  },
  publish(snapshot) { state.value = snapshot; },
});
provide('workflowActions', computed(() => state.value.actions));

const visibleTemplates = computed(() => state.value.templates.filter((template) =>
  template.label.toLowerCase().includes(paletteQuery.value.trim().toLowerCase()),
));
const paletteGroups = computed(() => [
  { key: 'input', label: copy.value.inputNodes },
  { key: 'processing', label: copy.value.processingNodes },
  { key: 'output', label: copy.value.outputNodes },
].map((group) => ({
  ...group,
  templates: visibleTemplates.value.filter((template) => template.group === group.key),
})).filter((group) => group.templates.length));
const selectedNode = computed(() => state.value.nodes.find((node) => node.id === selectedId.value));
const connectionTargets = computed(() => selectedNode.value
  ? state.value.nodes.filter((node) => node.id !== selectedNode.value.id &&
    !state.value.edges.some((edge) => edge.source === selectedNode.value.id && edge.target === node.id) &&
    state.value.actions?.isValidConnection({ source: selectedNode.value.id, target: node.id }))
  : []);

window.addEventListener('keydown', handleDeleteKey);
onBeforeUnmount(() => window.removeEventListener('keydown', handleDeleteKey));

watch(() => state.value.fitRequest?.id, async () => {
  await nextTick();
  flow.value?.fitView?.({ padding: 0.2, maxZoom: 0.85 });
});

function handleNodeChanges(changeset) {
  const changes = Array.from(changeset);
  const removed = changes.filter((change) => change.type === 'remove');
  if (removed.length) {
    state.value.actions?.deleteNodes(removed.map((change) => change.id));
    if (removed.some((change) => change.id === selectedId.value)) clearSelection();
    return;
  }
  const selected = changes.find((change) => change.type === 'select' && change.selected);
  if (selected) {
    selectedId.value = selected.id;
    selectedEdgeId.value = null;
  } else if (changes.some((change) => change.type === 'select' && change.id === selectedId.value && !change.selected)) {
    selectedId.value = null;
  }
  state.value.actions?.onNodesChange(changes);
}

function handleEdgeChanges(changeset) {
  const changes = Array.from(changeset);
  const selected = changes.find((change) => change.type === 'select' && change.selected);
  if (selected) {
    selectedEdgeId.value = selected.id;
    selectedId.value = null;
  } else if (changes.some((change) => change.type === 'select' && change.id === selectedEdgeId.value && !change.selected)) {
    selectedEdgeId.value = null;
  }
  if (changes.length) state.value.actions?.onEdgesChange(changes);
}

function addTemplate(type) {
  const offset = state.value.nodes.length % 5;
  state.value.actions?.addTemplate(type, { x: 100 + offset * 70, y: 100 + offset * 65 });
  void nextTick(() => flow.value?.fitView?.({ padding: 0.2, maxZoom: 0.85 }));
}

const templateMimeType = 'application/tabular-node-template';

function startPaletteDrag(event, type) {
  event.dataTransfer?.setData(templateMimeType, type);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
  draggingTemplate.value = true;
}

function allowPaletteDrop(event) {
  if (!Array.from(event.dataTransfer?.types || []).includes(templateMimeType)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
}

function dropPaletteNode(event) {
  const type = event.dataTransfer?.getData(templateMimeType);
  draggingTemplate.value = false;
  if (!type || !state.value.templates.some((template) => template.type === type)) return;
  event.preventDefault();
  const position = flow.value?.screenToFlowPosition?.({ x: event.clientX, y: event.clientY });
  if (position) state.value.actions?.addTemplate(type, position);
}

function handleDeleteKey(event) {
  if (!['Delete', 'Backspace'].includes(event.key) || event.defaultPrevented) return;
  if (event.composedPath().some((target) => target instanceof Element &&
    (target.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || target.isContentEditable))) return;
  if (!selectedId.value && !selectedEdgeId.value) return;
  event.preventDefault();
  if (selectedEdgeId.value) state.value.actions?.onEdgesChange([{ id: selectedEdgeId.value, type: 'remove' }]);
  else state.value.actions?.deleteNodes([selectedId.value]);
  clearSelection();
}

function openWorkflow(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (file) void state.value.actions?.importFile(file);
}

function isValidConnection(connection) {
  if (state.value.edges.some((edge) => edge.source === connection.source && edge.target === connection.target)) {
    return true;
  }
  return state.value.actions?.isValidConnection(connection) ?? false;
}

function connectSelected() {
  if (!selectedNode.value || !connectionTargetId.value) return;
  const connection = { source: selectedNode.value.id, target: connectionTargetId.value };
  if (isValidConnection(connection)) {
    state.value.actions?.onConnect(connection);
    connectionTargetId.value = '';
  }
}

function clearSelection() {
  selectedId.value = null;
  selectedEdgeId.value = null;
  connectionTargetId.value = '';
}

function selectNode(node) {
  selectedId.value = node.id;
  selectedEdgeId.value = null;
  connectionTargetId.value = '';
}

function selectEdge(edge) {
  selectedEdgeId.value = edge.id;
  selectedId.value = null;
  connectionTargetId.value = '';
}
</script>

<template>
  <div class="vue-editor vue-editor--full">
    <a class="skip-link" href="#vue-canvas">{{ copy.skip }}</a>
    <header class="vue-editor__header">
      <div class="vue-editor__brand">
        <img :src="nfdiLogo" alt="NFDI4Ing" />
        <div>
          <h1>Tabular <span>Flow editor</span></h1>
        </div>
      </div>
    </header>

    <Toolbar class="vue-editor__toolbar" aria-label="Workflow actions">
      <template #start>
        <div class="vue-editor__toolbar-group">
          <Button :label="copy.newWorkflow" size="small" outlined @click="state.actions?.newWorkflow(); clearSelection()" />
          <Button :label="copy.importWorkflow" size="small" @click="importInput?.click()" />
          <Button :label="copy.exportWorkflow" size="small" outlined @click="state.actions?.exportWorkflow()" />
          <span class="vue-editor__toolbar-separator" role="separator" aria-orientation="vertical" />
          <Button size="small" text class="vue-editor__template-button" @click="state.actions?.applyTemplate('ro-crate')">
            <img :src="roCrateIcon" alt="" />
            <span>{{ copy.roCrateWorkflow }}</span>
          </Button>
          <Button size="small" text class="vue-editor__template-button" @click="state.actions?.applyTemplate('coscine')">
            <img :src="coscineIcon" alt="" class="vue-editor__coscine-icon" />
            <span>{{ copy.coscineWorkflow }}</span>
          </Button>
        </div>
      </template>
      <template #end>
        <div class="vue-editor__toolbar-group">
          <Button label="EN" size="small" :outlined="state.language !== 'en'" aria-label="English" :aria-pressed="state.language === 'en'" @click="state.actions?.setLanguage('en')" />
          <Button label="DE" size="small" :outlined="state.language !== 'de'" aria-label="Deutsch" :aria-pressed="state.language === 'de'" @click="state.actions?.setLanguage('de')" />
        </div>
      </template>
    </Toolbar>
    <input ref="importInput" class="visually-hidden" type="file" accept=".json,application/json" tabindex="-1" :aria-label="copy.chooseFile" @change="openWorkflow" />
    <div class="vue-editor__message" :class="{ 'vue-editor__message--empty': !state.notice }" role="status" aria-live="polite">
      {{ state.notice }}
    </div>

    <div class="vue-editor__workspace">
      <aside class="vue-editor__palette" aria-label="Add workflow nodes">
        <InputText id="node-search" v-model="paletteQuery" :aria-label="copy.filter" fluid />
        <div v-if="selectedNode" class="vue-editor__selected-node" :aria-label="copy.selectedActions">
          <div class="vue-editor__selected-node-heading">
            <strong>{{ selectedNode.data?.label || copy.workflowNode }}</strong>
            <Button :label="copy.deleteNode" severity="danger" text size="small" @click="state.actions?.deleteNodes([selectedNode.id]); clearSelection()" />
          </div>
          <div v-if="connectionTargets.length" class="vue-editor__connect-form">
            <label for="connection-target">{{ copy.connectTo }}</label>
            <select id="connection-target" v-model="connectionTargetId">
              <option value="">{{ copy.chooseNode }}</option>
              <option v-for="node in connectionTargets" :key="node.id" :value="node.id">{{ node.data?.label || node.type }}</option>
            </select>
            <Button :label="copy.connectNodes" :disabled="!connectionTargetId" @click="connectSelected" />
          </div>
        </div>
        <div class="vue-editor__palette-list">
          <section v-for="group in paletteGroups" :key="group.key" class="vue-editor__palette-group"
            :aria-labelledby="`palette-group-${group.key}`">
            <h2 :id="`palette-group-${group.key}`" class="vue-editor__palette-group-title">{{ group.label }}</h2>
            <Button
              v-for="template in group.templates"
              :key="template.type"
              class="vue-editor__add-button"
              outlined
              draggable="true"
              @dragstart="startPaletteDrag($event, template.type)"
              @dragend="draggingTemplate = false"
              @click="addTemplate(template.type)"
            >
              <img v-if="template.icon" :src="template.icon" alt="" />
              <span>{{ template.label }}</span>
            </Button>
          </section>
          <p v-if="!visibleTemplates.length" class="vue-editor__empty">{{ copy.noMatches }}</p>
        </div>
        <div class="vue-editor__palette-footer">
          <img :src="rwthLogo" alt="RWTH Aachen University, Design Computation" />
        </div>
      </aside>

      <main id="vue-canvas" class="vue-editor__canvas" :class="{ 'vue-editor__canvas--drop-ready': draggingTemplate }" aria-label="Workflow canvas" @dragover="allowPaletteDrop" @drop="dropPaletteNode">
        <VueFlow
          ref="flow"
          :nodes="state.nodes"
          :edges="state.edges"
          :node-types="nodeTypes"
          :is-valid-connection="isValidConnection"
          :min-zoom="0.1"
          :delete-key-code="null"
          fit-view
          @nodes-change="handleNodeChanges"
          @edges-change="handleEdgeChanges"
          @connect="(connection) => state.actions?.onConnect(connection)"
          @node-click="({ node }) => selectNode(node)"
          @edge-click="({ edge }) => selectEdge(edge)"
          @pane-click="clearSelection"
        >
          <Background color="#d7dcef" bg-color="#f7f8fc" :gap="20" :size="1" />
          <Controls position="top-left" />
        </VueFlow>
      </main>

    </div>
  </div>
</template>
