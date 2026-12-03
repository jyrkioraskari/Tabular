<script setup>
import { computed, ref, watch } from 'vue';
import { searchTerminologyTerms } from '../services/terminologyApi.js';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const logo = 'https://terminology.nfdi4ing.de/ts/nfdi4ing_updated_logo.png';
const searchText = ref(props.data.defaultQuery ?? '');
const terms = ref([]);
const selectedTermIri = ref('');
const status = ref('');
const error = ref('');
const loading = ref(false);
const language = computed(() => props.data.language ?? 'en');
const german = computed(() => language.value === 'de');
let controller;
let debounceTimer;
async function runSearch(query) {
  controller?.abort();
  const trimmed = query.trim();
  if (!trimmed) {
    terms.value = []; selectedTermIri.value = ''; error.value = ''; loading.value = false;
    status.value = german.value ? 'Suchbegriff eingeben.' : 'Enter a term to search.';
    return;
  }
  controller = new AbortController();
  const active = controller;
  loading.value = true;
  error.value = '';
  status.value = german.value ? 'Terminologie wird durchsucht…' : 'Searching terminology...';
  try {
    const result = await searchTerminologyTerms({ query: trimmed, language: language.value,
      limit: props.data.limit, signal: active.signal });
    if (controller !== active) return;
    terms.value = result.terms;
    if (!result.terms.some((term) => term.iri === selectedTermIri.value)) selectedTermIri.value = '';
    status.value = result.total > result.terms.length
      ? (german.value ? `${result.terms.length} von ${result.total} Treffern angezeigt.` : `Showing ${result.terms.length} of ${result.total} matches.`)
      : result.terms.length === 1
        ? (german.value ? '1 Begriff gefunden.' : '1 terminology match found.')
        : (german.value ? `${result.terms.length} Begriffe gefunden.` : `${result.terms.length} terminology matches found.`);
  } catch (cause) {
    if (cause?.name === 'AbortError') return;
    terms.value = []; selectedTermIri.value = ''; status.value = '';
    error.value = cause?.message || (german.value ? 'Der Terminologiedienst konnte nicht durchsucht werden.' : 'Unable to search the Terminology Service.');
  } finally {
    if (controller === active) { controller = null; loading.value = false; }
  }
}
watch(() => [searchText.value, language.value, props.data.limit], (_, __, onCleanup) => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => void runSearch(searchText.value), 400);
  onCleanup(() => { clearTimeout(debounceTimer); controller?.abort(); });
}, { immediate: true });
function startTermDrag(event, term) {
  event.stopPropagation();
  event.dataTransfer.setData('application/tabulatrdm-term', JSON.stringify(term));
  event.dataTransfer.setData('text/plain', term.iri);
  event.dataTransfer.effectAllowed = 'copy';
}
function submit(event) { event.preventDefault(); clearTimeout(debounceTimer); void runSearch(searchText.value); }
</script>

<template>
  <div class="terminology-node" :class="{ selected }">
    <div class="terminology-node__header"><img :src="logo" alt="" class="terminology-node__icon" />
      <p class="terminology-node__title">{{ data.label }}</p></div>
    <form class="terminology-node__form nodrag nopan" @submit="submit">
      <label class="terminology-node__label" :for="`terminology-search-${id}`">{{ german ? 'Begriffe suchen' : 'Search concepts' }}</label>
      <div class="terminology-node__controls">
        <input :id="`terminology-search-${id}`" v-model="searchText" type="search" class="terminology-node__input"
          :placeholder="german ? 'z. B. Spannung' : 'e.g. stress'" />
        <button type="submit" class="terminology-node__button" :disabled="loading">
          {{ loading ? (german ? 'Suche läuft…' : 'Searching...') : (german ? 'Suchen' : 'Search') }}
        </button>
      </div>
    </form>
    <p v-if="status" class="terminology-node__status">{{ status }}</p>
    <p v-if="error" class="terminology-node__error">{{ error }}</p>
    <div class="terminology-node__results nodrag nopan nowheel">
      <ul v-if="terms.length"><li v-for="term in terms" :key="term.iri">
        <button type="button" draggable="true" class="terminology-node__result-button nodrag"
          :class="{ selected: term.iri === selectedTermIri }" @click="selectedTermIri = term.iri"
          @pointerdown.stop @dragstart="startTermDrag($event, term)">
          <span class="terminology-node__result-heading">
            <span>{{ term.label || (german ? 'Unbenannter Begriff' : 'Unnamed concept') }}</span>
            <span class="terminology-node__ontology">{{ term.ontologyPrefix || term.ontologyId || 'Ontology' }}</span>
          </span>
          <span v-if="term.definition" class="terminology-node__definition">{{ term.definition }}</span>
          <span class="terminology-node__iri">{{ term.curie || term.iri }}</span>
        </button>
        <a class="terminology-node__link nodrag" :href="term.iri" target="_blank" rel="noreferrer" @pointerdown.stop>
          {{ german ? 'Begriff öffnen' : 'Open concept' }}</a>
      </li></ul>
      <p v-else>{{ german ? 'Noch keine Begriffe aufgelistet.' : 'No terminology concepts listed yet.' }}</p>
    </div>
    <NodeInfoButton node-type="terminology" :language="data.language" />
  </div>
</template>
