<script setup>
import { computed, nextTick, ref, watch, inject } from 'vue';
import tabularSchemaIcon from '../assets/tabular_schema.png';
import { findRememberedAnnotations } from '../services/annotationMemory.js';
import { useAnnotationAutocomplete } from './useAnnotationAutocomplete.js';
import { useColumnAnnotationMemory } from './useColumnAnnotationMemory.js';
import { useColumnAnnotationSuggestions } from './useColumnAnnotationSuggestions.js';
import ColumnAnnotationReview from './ColumnAnnotationReview.vue';
import ColumnAnnotationMemoryControls from './ColumnAnnotationMemoryControls.vue';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const fields = computed(() => Array.isArray(props.data.fields) ? props.data.fields : []);
const hasTerminologyInput = computed(() => props.data.terminologyInput === true);
const unitInput = computed(() => props.data.unitInput ?? null);
const language = computed(() => props.data.language ?? 'en');
const german = computed(() => language.value === 'de');
const vocabularyId = computed(() => props.data.selectedVocabularyId || '');
const workbookKey = computed(() => props.data.workbookKey);
const sheetName = computed(() => props.data.sheetName);
const selectedColumn = ref(null);
const mobileReviewOpen = ref(false);
const workspace = ref(null);
const reviewButtons = ref([]);
watch(workbookKey, () => { selectedColumn.value = null; mobileReviewOpen.value = false; });

const autocomplete = useAnnotationAutocomplete({ fields, hasTerminologyInput, unitInput, vocabularyId, language });
const memory = useColumnAnnotationMemory({ id: props.id, fields,
  onFieldsChange: (id, nextFields) => actions.value.onColumnDescriptionFieldsChange(id, nextFields),
  language, vocabularyId, workbookKey });
const proposals = useColumnAnnotationSuggestions({ fields, workbookKey, sheetName, vocabularyId,
  hasTerminologyInput, quantityKind: computed(() => unitInput.value?.quantityKindFilter || ''), language });

function openReview(index) {
  selectedColumn.value = index;
  mobileReviewOpen.value = true;
  nextTick(() => workspace.value?.querySelector('[aria-label^="Review "][role="region"], [aria-label^="Prüfen "][role="region"]')?.focus());
}
function closeReview() {
  mobileReviewOpen.value = false;
  nextTick(() => reviewButtons.value[selectedColumn.value]?.focus());
}
function changeDescription(index, description, descriptionUri = '', descriptionLanguage = '', selectionMeta = {}) {
  if (description !== fields.value[index]?.description) proposals.invalidate();
  memory.commitFields(fields.value.map((field, position) => position === index
    ? { ...field, description, descriptionUri, descriptionLanguage } : field), selectionMeta);
}
function changeUnit(index, unit, unitUri = '', unitLanguage = '') {
  memory.commitFields(fields.value.map((field, position) => position === index
    ? { ...field, unit, unitUri, unitLanguage } : field));
}
function applyMeaning(index, candidate) {
  const field = fields.value[index];
  if (!field || proposals.review.value[index]?.inputKey !== proposals.fingerprint.value ||
    proposals.review.value[index]?.description !== field.description || field.descriptionUri === candidate.iri) return;
  memory.commitFields(fields.value.map((item, position) => position === index
    ? { ...item, descriptionUri: candidate.iri, descriptionLanguage: candidate.language || language.value } : item),
  { meaningLabel: candidate.label });
}
function applyUnit(index, suggestion) {
  const field = fields.value[index];
  if (!field || proposals.review.value[index]?.inputKey !== proposals.fingerprint.value ||
    proposals.review.value[index]?.description !== field.description || field.unitUri === suggestion.unit.unit) return;
  memory.commitFields(fields.value.map((item, position) => position === index
    ? { ...item, unit: suggestion.unit.label, unitUri: suggestion.unit.unit, unitLanguage: suggestion.unit.labelLanguage } : item),
  { unitLabel: suggestion.unit.label });
  proposals.dismiss(index, 'unit');
}
function applyRemembered(index, choice) {
  const field = fields.value[index];
  if (!field || (!field.description?.trim() && !field.header?.trim())) return;
  const current = findRememberedAnnotations(field, memory.availableMemory.value, { vocabularyId: vocabularyId.value });
  if (current[choice.kind]?.uri !== choice.uri) return;
  if (choice.kind === 'meaning') {
    if (field.descriptionUri === choice.uri) return;
    memory.commitFields(fields.value.map((item, position) => position === index
      ? { ...item, descriptionUri: choice.uri, descriptionLanguage: choice.language || language.value } : item),
    { meaningLabel: choice.label });
  } else {
    if (field.unitUri === choice.uri) return;
    memory.commitFields(fields.value.map((item, position) => position === index
      ? { ...item, unit: choice.label, unitUri: choice.uri, unitLanguage: choice.language } : item),
    { unitLabel: choice.label });
  }
  proposals.dismiss(index, choice.kind);
}
function applySuggestion(suggestion) {
  const active = autocomplete.activeField.value;
  if (!active) return;
  if (active.kind === 'description') {
    changeDescription(active.index, fields.value[active.index]?.description || suggestion.payload.description,
      suggestion.payload.descriptionUri, suggestion.payload.descriptionLanguage,
      { vocabularyId: suggestion.payload.vocabularyId });
    proposals.dismiss(active.index, 'meaning');
  } else {
    changeUnit(active.index, suggestion.payload.unit, suggestion.payload.unitUri, suggestion.payload.unitLanguage);
    proposals.dismiss(active.index, 'unit');
  }
  autocomplete.markApplied();
}
function dragOver(event) { event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'copy'; }
function dropDescription(event, index) {
  const raw = event.dataTransfer.getData('application/tabulatrdm-term');
  if (!raw) return;
  event.preventDefault(); event.stopPropagation();
  try {
    const term = JSON.parse(raw);
    changeDescription(index, fields.value[index]?.description || term.label || term.iri || '', term.iri || '',
      term.language || '', { vocabularyId: term.ontologyId || vocabularyId.value });
    proposals.dismiss(index, 'meaning');
  } catch { /* Ignore malformed internal payloads. */ }
}
function dropUnit(event, index) {
  const raw = event.dataTransfer.getData('application/tabulatrdm-unit');
  if (!raw) return;
  event.preventDefault(); event.stopPropagation();
  try {
    const unit = JSON.parse(raw);
    changeUnit(index, unit.label || unit.uri || '', unit.uri || '', unit.language || '');
    proposals.dismiss(index, 'unit');
  } catch { /* Ignore malformed internal payloads. */ }
}
function clearMeaning(index) {
  memory.commitFields(fields.value.map((field, position) => position === index
    ? { ...field, descriptionUri: '', descriptionLanguage: '' } : field));
}
</script>

<template>
  <div class="column-description-node" :class="{ selected }">
    <div class="column-description-node__header"><img :src="tabularSchemaIcon" alt="" class="column-description-node__icon" /><p class="column-description-node__title">{{ data.label }}</p></div>
    <div v-if="hasTerminologyInput || proposals.loading.value || proposals.error.value" class="column-description-node__review-controls nodrag nopan">
      <small v-if="hasTerminologyInput">{{ german ? 'Alle Vokabulare werden durchsucht' : 'Searching all vocabularies' }}</small>
      <small v-if="proposals.loading.value">{{ german ? 'Annotationen werden vorgeschlagen…' : 'Suggesting annotations...' }}</small>
      <p v-if="proposals.error.value" role="alert">{{ proposals.error.value }} <button type="button" @click="proposals.retry">{{ german ? 'Erneut versuchen' : 'Retry' }}</button></p>
    </div>
    <div ref="workspace" class="column-description-node__workspace" :class="{ 'column-description-node__workspace--review': mobileReviewOpen }">
      <div v-if="fields.length" class="column-description-node__table-wrap" :class="{ 'column-description-node__table-wrap--scrollable nodrag nopan nowheel': fields.length > 10 }">
        <table class="column-description-node__table"><thead><tr><th>{{ german ? 'Überschrift' : 'Header' }}</th><th>{{ german ? 'Prüfen' : 'Review' }}</th><th>{{ german ? 'Spaltenbeschreibung' : 'Column Description' }}</th><th>{{ german ? 'Einheit' : 'Unit' }}</th></tr></thead>
          <tbody><tr v-for="(field, index) in fields" :key="`${field.header || 'header'}-${index}`">
            <td>{{ field.header || `${german ? 'Spalte' : 'Column'} ${index + 1}` }}</td>
            <td><button :ref="(element) => reviewButtons[index] = element" type="button" class="nodrag nopan" :aria-label="`${german ? 'Spalte prüfen' : 'Review column'} ${field.header || index + 1}`" :aria-current="selectedColumn === index ? 'true' : undefined" @click="openReview(index)">{{ german ? 'Prüfen' : 'Review' }}</button></td>
            <td class="column-description-node__description-cell" @dragover="dragOver" @drop="dropDescription($event, index)">
              <input type="text" class="column-description-node__input" :class="{ 'column-description-node__linked-input': field.descriptionUri }"
                :value="field.description ?? ''" :aria-label="`${field.header || `Column ${index + 1}`} column ${index + 1} description`"
                :title="field.descriptionUri || undefined"
                :placeholder="hasTerminologyInput ? (german ? 'Zum Suchen tippen oder einen Begriff hierher ziehen' : 'Type to search, or drag a concept') : (german ? 'Begriff eingeben oder aus der Terminologie hierher ziehen' : 'Type or drag a terminology concept')"
                @input="changeDescription(index, $event.target.value)" @focus="autocomplete.begin(index, 'description')" @blur="autocomplete.close" @dragover="dragOver" @drop="dropDescription($event, index)" />
            </td>
            <td class="column-description-node__unit-cell" @dragover="dragOver" @drop="dropUnit($event, index)">
              <input type="text" class="column-description-node__input column-description-node__unit-input" :value="field.unit ?? ''"
                :aria-label="`${field.header || `Column ${index + 1}`} column ${index + 1} unit`" :title="field.unitUri || undefined"
                :placeholder="german ? 'Zum Suchen tippen oder eine Einheit hierher ziehen' : 'Type to search, or drag a unit'"
                @input="changeUnit(index, $event.target.value)" @focus="autocomplete.begin(index, 'unit')" @blur="autocomplete.close" @dragover="dragOver" @drop="dropUnit($event, index)" />
            </td>
          </tr></tbody>
        </table>
      </div>
      <p v-else class="column-description-node__empty">{{ german ? 'Keine Spaltenüberschriften vorhanden' : 'No headers available' }}</p>
      <button v-if="mobileReviewOpen" type="button" class="column-description-node__back nodrag nopan" @click="closeReview">{{ german ? 'Zurück zu den Spalten' : 'Back to columns' }}</button>
      <ColumnAnnotationReview :selected-index="selectedColumn" :rows="data.rows || []" :loading="proposals.loading.value" :error="proposals.error.value"
        :fields="fields" :review="proposals.review.value" :fingerprint="proposals.fingerprint.value" :memory="memory.availableMemory.value"
        :vocabulary-id="vocabularyId" :language="language" @retry="proposals.retry" @apply-remembered="applyRemembered"
        @apply-meaning="applyMeaning" @apply-unit="applyUnit" @dismiss-meaning="selectedColumn = null; closeReview()" @clear-meaning="clearMeaning" />
    </div>
    <div v-if="autocomplete.activeField.value && (autocomplete.suggestions.value.length || autocomplete.loading.value || autocomplete.error.value)" class="column-description-node__suggestions nodrag nopan" role="listbox">
      <p v-if="autocomplete.error.value" class="column-description-node__suggestion-status">{{ autocomplete.error.value }}</p>
      <p v-else-if="autocomplete.loading.value" class="column-description-node__suggestion-status">{{ german ? 'Suche läuft…' : 'Searching...' }}</p>
      <ul v-else><li v-for="suggestion in autocomplete.suggestions.value" :key="suggestion.key"><button type="button" class="column-description-node__suggestion" @pointerdown.prevent @click="applySuggestion(suggestion)"><span class="column-description-node__suggestion-label">{{ suggestion.label }}</span><span class="column-description-node__suggestion-secondary">{{ suggestion.secondary }}</span></button></li></ul>
    </div>
    <p v-if="unitInput?.quantityKindLabel" class="column-description-node__status">{{ german ? 'Einheiten gefiltert nach' : 'Unit suggestions filtered by' }} {{ unitInput.quantityKindLabel }}</p>
    <ColumnAnnotationMemoryControls :id="id" :language="language" :remember-annotations="memory.rememberAnnotations.value"
      :storage-error="memory.storageError.value" :annotation-memory="memory.annotationMemory.value" :group-settings="memory.groupSettings.value"
      :group-busy="memory.groupBusy.value" :group-error="memory.groupError.value" @change-group-settings="memory.changeGroupSettings"
      @refresh-group-choices="memory.refreshGroupChoices" @share-saved-choices="memory.shareSavedChoices" @remember-change="memory.handleRememberChange" />
    <NodeInfoButton :node-type="data.infoNodeType || 'columnDescription'" :language="data.language" />
  </div>
</template>
