<script setup>
import { computed, inject, ref, watch } from 'vue';
import { queryQuantityKinds } from '../services/qudtService.js';
import qudtAvatar from '../assets/qudt-avatar.jpg';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const rows = ref([]);
const filterText = ref('');
const loading = ref(false);
const loaded = ref(false);
const error = ref('');
const language = computed(() => props.data.language ?? 'en');
const german = computed(() => language.value === 'de');
const visibleRows = computed(() => rows.value.filter((row) => row.labelLanguage === language.value &&
  row.label.toLocaleLowerCase().includes(filterText.value.trim().toLocaleLowerCase())));
const status = computed(() => loading.value
  ? (german.value ? 'Größenarten werden geladen…' : 'Loading quantity kinds...')
  : loaded.value
    ? (german.value
      ? `${rows.value.length} ${rows.value.length === 1 ? 'Größenart geladen.' : 'Größenarten geladen.'}`
      : rows.value.length === 1 ? '1 quantity kind loaded.' : `${rows.value.length} quantity kinds loaded.`)
    : '');
const capitalizeInitial = (value) => value ? value[0].toLocaleUpperCase() + value.slice(1) : value;

watch(() => [props.data.limit, props.data.offset], async (_, __, onCleanup) => {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  loading.value = true;
  loaded.value = false;
  error.value = '';
  try {
    rows.value = await queryQuantityKinds({ limit: props.data.limit, offset: props.data.offset ?? 0, signal: controller.signal });
    if (controller.signal.aborted) return;
    loaded.value = true;
  } catch (cause) {
    if (cause?.name === 'AbortError') return;
    rows.value = [];
    error.value = cause?.message || (german.value ? 'Größenarten konnten nicht geladen werden.' : 'Unable to load quantity kinds.');
  } finally { if (!controller.signal.aborted) loading.value = false; }
}, { immediate: true });
</script>

<template>
  <div class="quantity-kind-node" :class="{ selected }">
    <div class="quantity-kind-node__header"><img :src="qudtAvatar" alt="" class="quantity-kind-node__icon" />
      <p class="quantity-kind-node__title">{{ data.label }}</p></div>
    <input :id="`quantity-kind-filter-${id}`" v-model="filterText" type="search" class="quantity-kind-node__filter-input nodrag"
      :aria-label="german ? 'Größenarten filtern' : 'Filter quantity kinds'"
      :placeholder="german ? 'Zum Filtern tippen' : 'Type to filter'" />
    <p v-if="status" class="quantity-kind-node__status">{{ status }}</p>
    <p v-if="data.selectedQuantityKind" class="quantity-kind-node__status">{{ german ? 'Ausgewählt:' : 'Selected:' }} {{ capitalizeInitial(data.selectedQuantityKind.label) }}</p>
    <p v-if="error" class="quantity-kind-node__error">{{ error }}</p>
    <div class="quantity-kind-node__results nowheel">
      <ul v-if="visibleRows.length"><li v-for="(row, index) in visibleRows" :key="`${row.qk}-${row.labelLanguage || index}`">
        <button type="button" class="quantity-kind-node__item-button nodrag"
          :class="{ selected: row.qk === data.selectedQuantityKind?.qk }"
          @click="actions.onQuantityKindSelect(id, row)">
          {{ capitalizeInitial(row.label) || (german ? 'Unbenannte Größenart' : 'Unnamed quantity kind') }}
        </button>
      </li></ul>
      <p v-else>{{ german ? 'Keine Größenarten für diese Sprache vorhanden.' : 'No quantity kinds listed for this language.' }}</p>
    </div>
    <NodeInfoButton node-type="quantityKind" :language="data.language" />
  </div>
</template>
