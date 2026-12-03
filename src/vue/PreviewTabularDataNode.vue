<script setup>
import { computed } from 'vue';
import spreadsheetIcon from '../assets/matt-icons_text-x-office-generic-spreadsheet.svg';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ data: { type: Object, required: true }, selected: Boolean });
const german = computed(() => props.data.language === 'de');
const headers = computed(() => Array.isArray(props.data.headers) ? props.data.headers : []);
const rows = computed(() => Array.isArray(props.data.rows) ? props.data.rows : []);
</script>

<template>
  <div class="preview-tabular-data-node" :class="{ selected }">
    <div class="preview-tabular-data-node__header">
      <img :src="spreadsheetIcon" alt="" class="preview-tabular-data-node__icon" />
      <p class="preview-tabular-data-node__title">{{ data.label }}</p>
    </div>
    <div v-if="headers.length" class="preview-tabular-data-node__table-wrap">
      <table class="preview-tabular-data-node__table">
        <thead><tr><th v-for="(header, index) in headers" :key="index">{{ header || `${german ? 'Spalte' : 'Column'} ${index + 1}` }}</th></tr></thead>
        <tbody><tr v-for="(row, rowIndex) in rows" :key="rowIndex">
          <td v-for="(_, columnIndex) in headers" :key="columnIndex">{{ row[columnIndex] ?? '' }}</td>
        </tr></tbody>
      </table>
    </div>
    <p v-else class="preview-tabular-data-node__empty">{{ german ? 'Keine Tabellendaten geladen' : 'No tabular data loaded' }}</p>
    <NodeInfoButton node-type="previewTabular" :language="data.language" />
  </div>
</template>
