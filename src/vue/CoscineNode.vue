<script setup>
import { computed, inject, ref, watch } from 'vue';
import coscineLogo from '../assets/coscine_rgb.svg';
import { fetchCoscineApplicationProfileDefinition, fetchCoscineResourceOptions, uploadROCrateToCoscine } from '../services/coscineApi.js';
import { configuredDatasetLicense, createROCratePackage } from '../services/roCrateExport.js';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const storageKey = 'tabular-rdm.coscine-api-token.v1';
function readStoredToken() {
  try { return window.localStorage.getItem(storageKey) || ''; } catch { return ''; }
}
const apiToken = ref(readStoredToken());
const rememberToken = ref(Boolean(apiToken.value));
const tokenStorageError = ref('');
const resources = ref([]);
const selectedResourceKey = ref('');
const loadingResources = ref(false);
const loadingProfile = ref(false);
const uploading = ref(false);
const uploadState = ref('idle');
const status = ref('');
const error = ref('');
let resourceRequestId = 0;
const german = computed(() => props.data.language === 'de');
const tokenHelpUrl = computed(() => german.value ? 'https://docs.coscine.de/de/token/' : 'https://docs.coscine.de/en/token/');
const tokenHelpTitle = computed(() => german.value
  ? 'Im Coscine-Nutzendenprofil Zugriffstoken öffnen, Name und Ablaufdatum angeben, Token erstellen und sofort kopieren.'
  : 'In your Coscine user profile, open Access Token, enter a name and expiration date, create the token, and copy it immediately.');
const uploadMetadata = computed(() => props.data.roCrateInput?.metadataContent?.trim() ?? '');
const canBuildCrate = computed(() => Boolean(props.data.roCrateInput?.jsonLdContent?.jsonLd?.trim()));
const datasetLicense = computed(() => configuredDatasetLicense(props.data.roCrateInput?.sheets) || props.data.roCrateInput?.datasetLicense || '');
const selectedResource = computed(() => resources.value.find((resource) => resource.key === selectedResourceKey.value) ?? null);
const uploadDisabled = computed(() => uploading.value || !apiToken.value.trim() || !selectedResource.value ||
  !canBuildCrate.value || !datasetLicense.value || !uploadMetadata.value);
const shownStatus = computed(() => status.value || (loadingProfile.value
  ? (german.value ? 'Coscine-Formular wird geladen…' : 'Loading Coscine form...')
  : canBuildCrate.value
    ? !datasetLicense.value
      ? (german.value ? 'Vor dem Hochladen eine Datenlizenz im RO-Crate-Schritt auswählen.' : 'Choose a dataset licence in the RO-Crate node before uploading.')
      : uploadMetadata.value
        ? (german.value ? 'RO-Crate-Ressource kann hochgeladen werden.' : 'Ready to upload the RO-Crate resource.')
        : (german.value ? 'Vor dem Hochladen Coscine-Metadaten speichern.' : 'Save Coscine metadata before uploading.')
    : (german.value ? 'Zum Hochladen einen RO-Crate-Schritt verbinden.' : 'Connect an RO-Crate node to upload.')));

watch([apiToken, rememberToken], () => {
  if (!rememberToken.value) return;
  try {
    if (apiToken.value) window.localStorage.setItem(storageKey, apiToken.value);
    else window.localStorage.removeItem(storageKey);
    tokenStorageError.value = '';
  } catch {
    tokenStorageError.value = german.value ? 'Das Token konnte in diesem Browser nicht gespeichert werden.' : 'The token could not be saved in this browser.';
  }
});
function changeRemember(event) {
  const shouldRemember = event.target.checked;
  try {
    if (shouldRemember && apiToken.value) window.localStorage.setItem(storageKey, apiToken.value);
    else window.localStorage.removeItem(storageKey);
    rememberToken.value = shouldRemember;
    tokenStorageError.value = '';
  } catch {
    event.target.checked = rememberToken.value;
    tokenStorageError.value = shouldRemember
      ? (german.value ? 'Das Token konnte in diesem Browser nicht gespeichert werden.' : 'The token could not be saved in this browser.')
      : (german.value ? 'Das gespeicherte Token konnte nicht aus diesem Browser entfernt werden.' : 'The stored token could not be removed from this browser.');
  }
}
async function loadResources(token) {
  const requestId = ++resourceRequestId;
  loadingResources.value = true;
  error.value = '';
  status.value = german.value ? 'Ressourcen werden geladen…' : 'Loading resources...';
  try {
    const result = await fetchCoscineResourceOptions(token);
    if (resourceRequestId !== requestId) return;
    const options = result.map((resource) => ({ ...resource, key: `${resource.projectId}:${resource.resourceId}` }));
    resources.value = options;
    if (!options.some((resource) => resource.key === selectedResourceKey.value)) {
      selectedResourceKey.value = options.some((resource) => resource.key === props.data.preselectedResourceKey)
        ? props.data.preselectedResourceKey : options[0]?.key ?? '';
    }
    status.value = options.length
      ? (german.value ? `${options.length} ${options.length === 1 ? 'Ressource geladen.' : 'Ressourcen geladen.'}` : `Loaded ${options.length} resource${options.length === 1 ? '' : 's'}.`)
      : (german.value ? 'Für dieses Token wurden keine beschreibbaren Ressourcen gefunden.' : 'No writable resources found for this token.');
  } catch (cause) {
    if (resourceRequestId !== requestId) return;
    error.value = cause?.message || (german.value ? 'Coscine-Ressourcen konnten nicht geladen werden.' : 'Could not load Coscine resources.');
    status.value = '';
  } finally {
    if (resourceRequestId === requestId) loadingResources.value = false;
  }
}
watch(apiToken, (_, __, onCleanup) => {
  resourceRequestId += 1;
  resources.value = [];
  selectedResourceKey.value = '';
  loadingResources.value = false;
  const token = apiToken.value.trim();
  if (!token) {
    error.value = '';
    status.value = german.value ? 'API-Token eingeben, um Ressourcen automatisch zu laden.' : 'Enter an API token to load resources automatically.';
    return;
  }
  error.value = '';
  status.value = german.value ? 'API-Token erkannt. Ressourcen werden geladen…' : 'API token detected. Loading resources...';
  const timer = setTimeout(() => void loadResources(token), 500);
  onCleanup(() => { clearTimeout(timer); resourceRequestId += 1; });
}, { immediate: true });
watch(german, () => {
  if (!apiToken.value.trim()) {
    status.value = german.value ? 'API-Token eingeben, um Ressourcen automatisch zu laden.' : 'Enter an API token to load resources automatically.';
  } else if (loadingResources.value) {
    status.value = german.value ? 'Ressourcen werden geladen…' : 'Loading resources...';
  } else if (loadingProfile.value) {
    status.value = german.value ? 'Coscine-Formular wird geladen…' : 'Loading Coscine form...';
  } else if (resources.value.length && !error.value && !uploading.value) {
    status.value = german.value
      ? `${resources.value.length} ${resources.value.length === 1 ? 'Ressource geladen.' : 'Ressourcen geladen.'}`
      : `Loaded ${resources.value.length} resource${resources.value.length === 1 ? '' : 's'}.`;
  }
});
watch([selectedResource, apiToken], async ([resource, token], _, onCleanup) => {
  if (!resource || !token.trim()) { actions.value.onCoscineApplicationProfileLoaded(props.id, null); return; }
  let active = true;
  onCleanup(() => { active = false; });
  loadingProfile.value = true;
  error.value = '';
  status.value = german.value ? 'Coscine-Formular wird geladen…' : 'Loading Coscine form...';
  try {
    const profile = await fetchCoscineApplicationProfileDefinition(token, resource.applicationProfileUri);
    if (!active) return;
    actions.value.onCoscineApplicationProfileLoaded(props.id, {
      ...profile, resourceId: resource.resourceId, resourceName: resource.resourceName,
      projectId: resource.projectId, projectName: resource.projectName,
    });
    status.value = '';
  } catch (cause) {
    if (!active) return;
    actions.value.onCoscineApplicationProfileLoaded(props.id, null);
    error.value = cause?.message || (german.value ? 'Das Coscine-Formular konnte nicht geladen werden.' : 'Could not load the Coscine form.');
    status.value = '';
  } finally {
    if (active) loadingProfile.value = false;
  }
}, { immediate: true });
watch(() => [apiToken.value, datasetLicense.value, selectedResourceKey.value], () => { uploadState.value = 'idle'; });
watch(() => [Boolean(apiToken.value.trim()), Boolean(selectedResource.value), uploadState.value], () => {
  actions.value.onCoscineUploadStateChange(props.id, {
    hasToken: apiToken.value.trim().length > 0,
    hasSelectedResource: Boolean(selectedResource.value),
    uploadState: uploadState.value,
  });
}, { immediate: true });

async function upload() {
  if (uploadDisabled.value) return;
  uploading.value = true;
  uploadState.value = 'uploading';
  error.value = '';
  status.value = 'Building RO-Crate...';
  try {
    const input = props.data.roCrateInput;
    const cratePackage = await createROCratePackage({
      jsonLdContent: input?.jsonLdContent, sheets: input?.sheets, columnDescriptions: input?.columnDescriptions,
      sourceFile: input?.sourceFile, selectedSheetName: input?.selectedSheetName,
      datasetLicense: datasetLicense.value,
    });
    status.value = 'Uploading RO-Crate...';
    await uploadROCrateToCoscine({
      apiToken: apiToken.value, projectId: selectedResource.value?.projectId,
      resourceId: selectedResource.value?.resourceId, crateBlob: cratePackage.blob,
      fileName: cratePackage.fileName, metadataContent: uploadMetadata.value,
      profile: props.data.coscineApplicationProfile,
    });
    status.value = `Uploaded ${cratePackage.fileName}.`;
    uploadState.value = 'uploaded';
  } catch (cause) {
    error.value = cause?.message || 'Could not upload the RO-Crate.';
    status.value = '';
    uploadState.value = 'error';
  } finally { uploading.value = false; }
}
</script>

<template>
  <div class="coscine-node" :class="{ selected }">
    <div class="coscine-node__header"><img :src="coscineLogo" alt="" class="coscine-node__icon" />
      <p class="coscine-node__title">{{ data.label }}</p></div>
    <form @submit.prevent>
      <label class="coscine-node__label">
        <span class="coscine-node__label-heading"><span>API token</span>
          <a class="coscine-node__help-link nodrag nopan" :href="tokenHelpUrl" target="_blank" rel="noreferrer"
            :title="tokenHelpTitle" :aria-label="`${german ? 'So erstellst du ein Coscine-API-Token' : 'How to get a Coscine API token'} (${german ? 'öffnet einen neuen Tab' : 'opens in a new tab'})`">
            {{ german ? 'Token erstellen ↗' : 'How to get one ↗' }}</a>
        </span>
        <input v-model="apiToken" class="coscine-node__input nodrag" type="password" placeholder="Bearer token" autocomplete="off" />
      </label>
      <label class="coscine-node__remember nodrag"><input type="checkbox" :checked="rememberToken" @change="changeRemember" />
        {{ german ? 'Token in diesem Browser merken' : 'Remember token in this browser' }}</label>
    </form>
    <p v-if="tokenStorageError" class="coscine-node__storage-error">{{ tokenStorageError }}</p>
    <label class="coscine-node__label">{{ german ? 'Ressource' : 'Resource' }}
      <select v-model="selectedResourceKey" class="coscine-node__select nodrag" :disabled="loadingResources || !resources.length">
        <option value="">{{ german ? 'Ressource auswählen' : 'Select a resource' }}</option>
        <option v-for="resource in resources" :key="resource.key" :value="resource.key">
          {{ resource.projectName }} / {{ resource.resourceName }}{{ resource.resourceType ? ` (${resource.resourceType})` : '' }}
        </option>
      </select>
    </label>
    <button type="button" class="coscine-node__button coscine-node__button--primary nodrag" :disabled="uploadDisabled" @click="upload">
      {{ uploading ? (german ? 'Wird hochgeladen…' : 'Uploading...') : (german ? 'RO-Crate hochladen' : 'Upload RO-Crate') }}
    </button>
    <p class="coscine-node__status">{{ shownStatus }}</p>
    <p v-if="error" class="coscine-node__error" role="alert">{{ error }}</p>
    <NodeInfoButton node-type="coscine" :language="data.language" />
  </div>
</template>
