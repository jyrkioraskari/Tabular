<script setup>
import { computed, inject, ref } from 'vue';
import tabularFileIcon from '../assets/tabular-file-icon.png';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const fileInput = ref(null);
const dragDepth = ref(0);
const loading = ref(false);
const dragging = ref(false);
const error = ref('');
const german = computed(() => props.data.language === 'de');
const supportedFileName = /\.(csv|tsv|txt|xls|xlsx|xlsm|xlsb|ods|html|htm)$/i;

async function loadFile(file) {
  loading.value = true;
  error.value = '';
  try {
    const content = await file.arrayBuffer();
    actions.value.onTabularLoaded(props.id, file.name, content,
      props.data.hasHeaderManuallySet ? props.data.hasHeader === true : undefined,
      props.data.transposeManuallySet ? props.data.transpose === true : undefined);
  } catch (cause) {
    error.value = cause?.message || 'Could not read this tabular file';
  } finally {
    loading.value = false;
  }
}
function fileChange(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (file) void loadFile(file);
}
function hasDraggedFiles(event) {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files') || event.dataTransfer?.files?.length > 0;
}
function dragEnter(event) {
  if (!hasDraggedFiles(event)) return;
  event.preventDefault(); event.stopPropagation();
  dragDepth.value += 1;
  dragging.value = true;
}
function dragOver(event) {
  if (!hasDraggedFiles(event)) return;
  event.preventDefault(); event.stopPropagation();
  event.dataTransfer.dropEffect = 'copy';
}
function dragLeave(event) {
  if (!dragDepth.value) return;
  event.stopPropagation();
  dragDepth.value = Math.max(0, dragDepth.value - 1);
  if (!dragDepth.value) dragging.value = false;
}
function dropFile(event) {
  if (!hasDraggedFiles(event)) return;
  event.preventDefault(); event.stopPropagation();
  dragDepth.value = 0;
  dragging.value = false;
  const file = event.dataTransfer.files?.[0];
  if (!file) return;
  if (!supportedFileName.test(file.name)) {
    error.value = 'Drop a CSV, TSV, Excel, ODS, or HTML table file.';
    return;
  }
  void loadFile(file);
}
</script>

<template>
  <div class="tabular-file-node" :class="{ selected, 'tabular-file-node--drop-target': dragging }"
    @dragenter="dragEnter" @dragover="dragOver" @dragleave="dragLeave" @drop="dropFile">
    <div class="tabular-file-node__header"><img :src="tabularFileIcon" alt="" class="tabular-file-node__icon" />
      <p class="tabular-file-node__title">{{ data.label }}</p></div>
    <button type="button" class="tabular-file-node__button" @click="fileInput?.click()">
      {{ loading ? (german ? 'Wird gelesen…' : 'Reading...') : (german ? 'Tabellendatei auswählen' : 'Select tabular file') }}
    </button>
    <p class="tabular-file-node__drop-hint">{{ german ? 'oder CSV- bzw. Tabellendatei hier ablegen' : 'or drop a CSV or spreadsheet here' }}</p>
    <label v-if="data.fileName" class="tabular-file-node__header-option nodrag">
      <input type="checkbox" :checked="data.hasHeader === true" @change="actions.onTabularHasHeaderChange(id, $event.target.checked)" />
      {{ german ? 'Tabelle hat Spaltenüberschriften' : 'Table has column headers' }}
    </label>
    <details class="tabular-file-node__advanced nodrag"><summary>{{ german ? 'Erweiterte Optionen' : 'Advanced options' }}</summary>
      <label class="tabular-file-node__header-option nodrag">
        <input type="checkbox" :checked="data.transpose === true" @change="actions.onTabularTransposeChange(id, $event.target.checked)" />
        {{ german ? 'Zeilen in Spalten umwandeln (bis zur ersten leeren Zeile oder geänderten Spaltenzahl)' : 'Rotate rows into columns (stop at empty row or column-count change)' }}
      </label>
    </details>
    <input ref="fileInput" type="file" class="tabular-file-node__input"
      accept=".csv,.tsv,.txt,.xls,.xlsx,.xlsm,.xlsb,.ods,.html,.htm,text/csv,text/tab-separated-values,text/html,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.oasis.opendocument.spreadsheet"
      @change="fileChange" />
    <p class="tabular-file-node__meta">{{ data.fileName || (german ? 'Keine Tabellendatei geladen' : 'No tabular file loaded') }}</p>
    <div v-if="['queued', 'running'].includes(data.rdfConversionState)" class="tabular-file-node__conversion" role="status" aria-live="polite">
      <div class="tabular-file-node__conversion-label"><span>Converting data to RDF in background</span><span>{{ data.rdfConversionProgress || 0 }}%</span></div>
      <progress max="100" :value="data.rdfConversionProgress || 0" />
    </div>
    <p v-if="data.rdfConversionState === 'complete'" class="tabular-file-node__conversion-status">RDF conversion complete.</p>
    <p v-if="data.rdfConversionError" class="tabular-file-node__conversion-error">{{ data.rdfConversionError }}</p>
    <p v-if="error" class="tabular-file-node__meta" role="alert">{{ error }}</p>
    <NodeInfoButton node-type="tabularFile" :language="data.language" />
  </div>
</template>
