<script setup>
import { computed, ref, watch } from 'vue';
import { queryUnits } from '../services/qudtService.js';
import qudtAvatar from '../assets/qudt-avatar.jpg';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const units = ref([]);
const selectedUnit = ref(null);
const filterText = ref('');
const loading = ref(false);
const loaded = ref(false);
const error = ref('');
const language = computed(() => props.data.language ?? 'en');
const german = computed(() => language.value === 'de');
const visibleUnits = computed(() => units.value.filter((unit) => unit.labelLanguage === language.value &&
  (!props.data.quantityKindFilter || unit.quantityKinds.includes(props.data.quantityKindFilter)) &&
  unit.label.toLocaleLowerCase().includes(filterText.value.trim().toLocaleLowerCase())));
const status = computed(() => loading.value
  ? (german.value ? 'Einheiten werden geladen…' : 'Loading units...')
  : loaded.value
    ? (german.value
      ? `${units.value.length} ${units.value.length === 1 ? 'Einheit geladen.' : 'Einheiten geladen.'}`
      : units.value.length === 1 ? '1 unit loaded.' : `${units.value.length} units loaded.`)
    : '');
const currentUnit = computed(() => visibleUnits.value.find((unit) => unit.unit === selectedUnit.value?.unit) ?? visibleUnits.value[0] ?? null);
watch(() => [props.data.limit, props.data.offset], async (_, __, onCleanup) => {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  loading.value = true;
  loaded.value = false;
  error.value = '';
  try {
    units.value = await queryUnits({ limit: props.data.limit, offset: props.data.offset ?? 0, signal: controller.signal });
    if (controller.signal.aborted) return;
    loaded.value = true;
  } catch (cause) {
    if (cause?.name === 'AbortError') return;
    units.value = [];
    error.value = cause?.message || (german.value ? 'Einheiten konnten nicht geladen werden.' : 'Unable to load units.');
  } finally { if (!controller.signal.aborted) loading.value = false; }
}, { immediate: true });

function startUnitDrag(event, unit) {
  event.stopPropagation();
  event.dataTransfer.setData('application/tabulatrdm-unit', JSON.stringify({
    label: unit.label || (german.value ? 'Unbenannte Einheit' : 'Unnamed unit'),
    uri: unit.unit,
    language: unit.labelLanguage,
  }));
  event.dataTransfer.setData('text/plain', unit.label || unit.unit);
  event.dataTransfer.effectAllowed = 'copy';
}
</script>

<template>
  <div class="unit-node" :class="{ selected }">
    <div class="unit-node__header"><img :src="qudtAvatar" alt="" class="unit-node__icon" />
      <p class="unit-node__title">{{ data.label }}</p></div>
    <input :id="`unit-filter-${id}`" v-model="filterText" type="search" class="unit-node__filter-input nodrag"
      :aria-label="german ? 'Einheiten filtern' : 'Filter units'" :placeholder="german ? 'Zum Filtern tippen' : 'Type to filter'" />
    <p v-if="status" class="unit-node__status">{{ status }}</p>
    <p v-if="error" class="unit-node__error">{{ error }}</p>
    <p v-if="data.quantityKindLabel" class="unit-node__status">{{ german ? 'Gefiltert nach' : 'Filtered by' }} {{ data.quantityKindLabel }}</p>
    <div class="unit-node__results nodrag nopan nowheel">
      <ul v-if="visibleUnits.length"><li v-for="(unit, index) in visibleUnits" :key="`${unit.unit}-${unit.labelLanguage || index}`">
        <button type="button" draggable="true" class="unit-node__item-button nodrag" :class="{ selected: unit.unit === currentUnit?.unit }"
          @pointerdown.stop @dragstart="startUnitDrag($event, unit)" @click="selectedUnit = unit">
          {{ unit.label || (german ? 'Unbenannte Einheit' : 'Unnamed unit') }}
        </button>
      </li></ul>
      <p v-else>{{ german ? 'Keine Einheiten für diese Sprache vorhanden.' : 'No units listed for this language.' }}</p>
    </div>
    <NodeInfoButton node-type="unit" :language="data.language" />
  </div>
</template>
