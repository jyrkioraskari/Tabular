<script setup>
import { computed, inject, ref, watch } from 'vue';
import { DEFAULT_PROFILE_QUERY, fetchAimsApplicationProfiles, getProfileBaseUri } from '../services/aimsApi.js';
import aimsIcon from '../assets/aims.png';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const german = computed(() => props.data.language === 'de');
const invalidated = computed(() => props.data.invalidated === true);
const searchText = ref(props.data.defaultQuery ?? DEFAULT_PROFILE_QUERY);
const profiles = ref([]);
const status = ref(searchText.value.trim() ? 'Searching...' : 'Enter a search string.');
const error = ref('');
const loading = ref(false);
const selectedProfileBaseUri = ref('');
const loadingProfile = ref(false);
let controller;
let debounceTimer;
let hasQueuedInitialSearch = false;

async function runSearch(query) {
  controller?.abort();
  const trimmed = query.trim();
  if (!trimmed) {
    profiles.value = []; error.value = ''; loading.value = false;
    status.value = german.value ? 'Suchbegriff eingeben.' : 'Enter a search string.';
    return;
  }
  controller = new AbortController();
  const active = controller;
  loading.value = true;
  error.value = '';
  status.value = german.value ? 'Suche läuft…' : 'Searching...';
  try {
    const result = await fetchAimsApplicationProfiles({ query: trimmed, signal: active.signal });
    if (controller !== active) return;
    profiles.value = result;
    status.value = result.length === 1
      ? (german.value ? '1 Metadatenprofil gefunden.' : '1 metadata profile found.')
      : (german.value ? `${result.length} Metadatenprofile gefunden.` : `${result.length} metadata profiles found.`);
  } catch (cause) {
    if (cause?.name === 'AbortError') return;
    profiles.value = [];
    error.value = cause?.message || (german.value ? 'Metadatenprofile konnten nicht durchsucht werden.' : 'Unable to search metadata profiles.');
    status.value = '';
  } finally {
    if (controller === active) { controller = null; loading.value = false; }
  }
}
watch(searchText, (_, __, onCleanup) => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => void runSearch(searchText.value), hasQueuedInitialSearch ? 400 : 0);
  hasQueuedInitialSearch = true;
  onCleanup(() => { clearTimeout(debounceTimer); controller?.abort(); });
}, { immediate: true });
watch(german, () => {
  if (!searchText.value.trim()) status.value = german.value ? 'Suchbegriff eingeben.' : 'Enter a search string.';
  else if (loading.value) status.value = german.value ? 'Suche läuft…' : 'Searching...';
  else if (!error.value) status.value = profiles.value.length === 1
    ? (german.value ? '1 Metadatenprofil gefunden.' : '1 metadata profile found.')
    : (german.value ? `${profiles.value.length} Metadatenprofile gefunden.` : `${profiles.value.length} metadata profiles found.`);
});
function submit(event) { event.preventDefault(); clearTimeout(debounceTimer); void runSearch(searchText.value); }
async function selectProfile(profile) {
  if (invalidated.value) {
    error.value = german.value
      ? 'Inaktiv: Die verbundene Coscine-Ressource liefert dieses Metadatenprofil.'
      : 'Inactive: the connected Coscine resource supplies this metadata form profile.';
    return;
  }
  selectedProfileBaseUri.value = getProfileBaseUri(profile);
  loadingProfile.value = true;
  error.value = '';
  try { await actions.value.onProfileSelect(props.id, profile); }
  catch (cause) { error.value = cause?.message || (german.value ? 'Das ausgewählte Metadatenprofil konnte nicht geladen werden.' : 'Unable to load selected metadata profile.'); }
  finally { loadingProfile.value = false; }
}
</script>

<template>
  <div class="profile-search-node" :class="{ selected, invalidated }">
    <div class="profile-search-node__header"><img :src="aimsIcon" alt="" class="profile-search-node__icon" />
      <p class="profile-search-node__title">{{ data.label }}</p></div>
    <form class="profile-search-node__form nodrag nopan" @submit="submit">
      <label class="profile-search-node__label" :for="`profile-search-${id}`">{{ german ? 'Suchbegriff' : 'Search string' }}</label>
      <div class="profile-search-node__controls">
        <input :id="`profile-search-${id}`" v-model="searchText" type="search" class="profile-search-node__input" placeholder="RO-kit" />
        <button type="submit" class="profile-search-node__button" :disabled="loading">
          {{ loading ? (german ? 'Suche läuft…' : 'Searching...') : (german ? 'Suchen' : 'Search') }}
        </button>
      </div>
    </form>
    <p v-if="status" class="profile-search-node__status">{{ status }}</p>
    <p v-if="invalidated" class="profile-search-node__invalidated">
      {{ german ? 'Inaktiv, solange Coscine das Profil für das verbundene Metadatenformular liefert.' : 'Inactive while Coscine supplies the connected Metadata Form profile.' }}
    </p>
    <p v-if="error" class="profile-search-node__error" role="alert">{{ error }}</p>
    <div class="profile-search-node__results nowheel">
      <ul v-if="profiles.length"><li v-for="(profile, index) in profiles" :key="`${profile.name || 'profile'}-${getProfileBaseUri(profile) || index}`">
        <button type="button" class="profile-search-node__result-button"
          :class="{ selected: getProfileBaseUri(profile) === selectedProfileBaseUri }"
          :disabled="loadingProfile || invalidated" :title="getProfileBaseUri(profile) || undefined"
          @click="selectProfile(profile)">
          {{ profile.name || (german ? 'Unbenanntes Metadatenprofil' : 'Unnamed metadata profile') }}
        </button>
      </li></ul>
      <p v-else>{{ german ? 'Noch keine Metadatenprofile aufgelistet.' : 'No metadata profiles listed yet.' }}</p>
    </div>
    <NodeInfoButton node-type="profileSearch" :language="data.language" />
  </div>
</template>
