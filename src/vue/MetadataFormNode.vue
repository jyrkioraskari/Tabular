<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import '@ulb-darmstadt/shacl-form';
import { fetchDefaultMetadataShapes, fetchExternalClassInstances, fetchExternalMetadataRdf } from '../services/metadataShapesService.js';
import { deleteBrowserDraftsWithPrefix, readBrowserDraft, writeBrowserDraft } from '../services/browserDrafts.js';
import { preserveMetadataValues } from '../services/metadataLanguageRdf.js';
import metadataFormIcon from '../assets/Architetto_--_Formulario.svg';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const defaultSubject = 'https://example.org/datasets/ro-kit';
const defaultValues = `@prefix dcat: <http://www.w3.org/ns/dcat#> .
@prefix dcterms: <http://purl.org/dc/terms/> .

<${defaultSubject}>
  a dcat:Dataset ;
  dcterms:conformsTo <https://w3id.org/nfdi4ing/profiles/4a5d4526-34d4-4b00-8f8f-4b13dd48e6d6> ;
  dcterms:title "RO-kit dataset"@en .
`;
const draftPrefix = 'tabular-rdm.metadata-form-draft.v1';
const language = computed(() => props.data.language === 'de' ? 'de' : 'en');
const german = computed(() => language.value === 'de');
const formElement = ref(null);
const isValid = ref(false);
const hasSaved = ref(false);
const defaultShapes = ref('');
const shapesError = ref('');
const vocabularyWarning = ref('');
const storageError = ref('');
const shapes = computed(() => props.data.shapes || defaultShapes.value);
const formKey = computed(() => props.data.shapesKey || (props.data.shapes ? `profile-${props.data.profileBaseUri}` : 'default'));
const rootShapeSubject = computed(() => props.data.shapesSource === 'coscine' ? props.data.profileBaseUri || undefined : undefined);
const profileId = computed(() => props.data.shapesSource === 'coscine'
  ? `coscine:${props.data.profileBaseUri || ''}:${props.data.coscineResourceId || ''}`
  : props.data.shapesSource === 'aims' ? `aims:${props.data.profileBaseUri || ''}` : 'default');
const storageKey = computed(() => `${draftPrefix}:${props.id}:${encodeURIComponent(profileId.value)}`);
const storedDraft = ref(readBrowserDraft(storageKey.value));
const rememberDraft = computed(() => storedDraft.value?.enabled === true);
const initialValues = ref(undefined);
const initialSubject = ref(undefined);
let previousFormIdentity = null;
let autosaveTimer;
let pendingValidity = null;
let languageObserver;

watch(() => [formKey.value, storageKey.value, props.data.carriedValuesRdf, language.value], () => {
  const sameForm = previousFormIdentity?.formKey === formKey.value && previousFormIdentity?.storageKey === storageKey.value;
  let liveRdf = '';
  let liveSubject;
  if (sameForm && previousFormIdentity.language !== language.value) {
    try {
      liveRdf = formElement.value?.serialize?.() || '';
      liveSubject = (formElement.value?.shadowRoot || formElement.value)
        ?.querySelector('shacl-node[data-node-id]')?.getAttribute('data-node-id') || undefined;
      ({ rdf: liveRdf, subject: liveSubject } = preserveMetadataValues(liveRdf, liveSubject));
    } catch { /* Preserve saved values while the form is loading. */ }
  }
  storedDraft.value = readBrowserDraft(storageKey.value);
  const savedRdf = typeof storedDraft.value?.rdf === 'string' ? storedDraft.value.rdf : '';
  const hasPrefill = Boolean(liveRdf || props.data.carriedValuesRdf || savedRdf);
  initialValues.value = liveRdf || props.data.carriedValuesRdf || savedRdf || (props.data.shapes ? undefined : defaultValues);
  initialSubject.value = liveRdf && liveSubject ? liveSubject : hasPrefill || props.data.shapes ? undefined : defaultSubject;
  previousFormIdentity = { formKey: formKey.value, storageKey: storageKey.value, language: language.value };
}, { immediate: true, flush: 'sync' });

watch(() => props.data.shapes, (provided, _, onCleanup) => {
  if (provided) return;
  let active = true;
  onCleanup(() => { active = false; });
  shapesError.value = '';
  fetchDefaultMetadataShapes().then((loaded) => { if (active) defaultShapes.value = loaded; })
    .catch((cause) => { if (active) shapesError.value = cause?.message || 'Unable to load metadata shapes.'; });
}, { immediate: true });

function saveDraft(rdf, valid) {
  const draft = { enabled: true, rdf, valid };
  try {
    writeBrowserDraft(storageKey.value, draft);
    storedDraft.value = draft;
    storageError.value = '';
    return true;
  } catch {
    storageError.value = 'Metadata could not be saved in this browser.';
    return false;
  }
}
function removeSavedDraft() {
  try {
    deleteBrowserDraftsWithPrefix(`${draftPrefix}:${props.id}:`);
    storedDraft.value = null;
    storageError.value = '';
  } catch {
    storageError.value = 'Saved metadata could not be removed from this browser.';
  }
}
function rememberChange(event) {
  if (!event.target.checked) { removeSavedDraft(); return; }
  try { saveDraft(formElement.value?.serialize?.() || initialValues.value || '', isValid.value); }
  catch { storageError.value = 'Wait for the metadata form to finish loading, then try again.'; }
}
function saveCurrentValues(emit) {
  if (pendingValidity === null || typeof formElement.value?.serialize !== 'function') return;
  clearTimeout(autosaveTimer);
  const valid = pendingValidity;
  pendingValidity = null;
  const rdf = formElement.value.serialize();
  if (rememberDraft.value) saveDraft(rdf, valid);
  if (emit && valid) actions.value.onMetadataRdfChange(props.id, rdf);
}
function formChange(event) {
  const valid = Boolean(event?.detail?.valid);
  isValid.value = valid;
  hasSaved.value = false;
  if (!valid) actions.value.onMetadataRdfChange(props.id, '');
  pendingValidity = valid;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => saveCurrentValues(true), 400);
}
function formSubmit(event) {
  event.preventDefault();
  isValid.value = true;
  hasSaved.value = true;
  pendingValidity = true;
  saveCurrentValues(true);
}
const onPageHide = () => saveCurrentValues(false);
watch(() => [formElement.value, shapes.value, language.value], (_, __, onCleanup) => {
  const form = formElement.value;
  if (!form || !shapes.value) return;
  form.setRdfUrlResolver?.(fetchExternalMetadataRdf);
  form.setClassInstanceProvider?.(async (classes) => {
    try {
      return await fetchExternalClassInstances(classes, { onError: (failures) => {
        if (formElement.value === form) vocabularyWarning.value = `${failures.length} external metadata vocabular${failures.length === 1 ? 'y is' : 'ies are'} temporarily unavailable. Some choice lists may be incomplete.`;
      } });
    } catch { return ''; }
  });
  const defaultEmptyLanguages = () => {
    for (const input of (form.shadowRoot || form).querySelectorAll('input.lang-chooser')) {
      input.title = german.value ? 'Sprache des Textes' : 'Language of the text';
      input.placeholder = german.value ? 'Sprache?' : 'lang?';
      if (input.value) continue;
      input.value = language.value;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  defaultEmptyLanguages();
  languageObserver?.disconnect();
  languageObserver = new MutationObserver(defaultEmptyLanguages);
  languageObserver.observe(form.shadowRoot || form, { childList: true, subtree: true });
  form.addEventListener('change', formChange);
  form.addEventListener('submit', formSubmit);
  window.addEventListener('pagehide', onPageHide);
  onCleanup(() => {
    clearTimeout(autosaveTimer);
    saveCurrentValues(false);
    languageObserver?.disconnect();
    form.removeEventListener('change', formChange);
    form.removeEventListener('submit', formSubmit);
    window.removeEventListener('pagehide', onPageHide);
  });
}, { flush: 'post' });

watch(() => [formKey.value, shapes.value, storageKey.value], () => {
  isValid.value = false;
  hasSaved.value = false;
  vocabularyWarning.value = '';
  if (!props.data.carriedValuesRdf) {
    const saved = readBrowserDraft(storageKey.value);
    actions.value.onMetadataRdfChange(props.id, saved?.valid ? saved.rdf : '');
  }
}, { immediate: true });
onBeforeUnmount(() => { clearTimeout(autosaveTimer); languageObserver?.disconnect(); });
</script>

<template>
  <div class="metadata-form-node" :class="{ selected }">
    <div class="metadata-form-node__header"><img :src="metadataFormIcon" alt="" class="metadata-form-node__icon" />
      <p class="metadata-form-node__title">{{ data.label }}</p></div>
    <div class="metadata-form-node__form-wrap">
      <shacl-form v-if="shapes" :key="formKey" ref="formElement"
        :data-shapes="shapes" :data-values="initialValues" :data-values-subject="initialSubject"
        :data-shape-subject="rootShapeSubject"
        :data-language="language" :data-loading="german ? 'Wird geladen…' : 'Loading...'"
        data-show-root-shape-label="" />
      <p v-else class="metadata-form-node__loading">{{ shapesError || (german ? 'Metadatenformular wird geladen…' : 'Loading metadata form...') }}</p>
    </div>
    <p v-if="vocabularyWarning" class="metadata-form-node__status" role="status">{{ vocabularyWarning }}</p>
    <p class="metadata-form-node__status">{{ hasSaved
      ? (german ? 'Metadaten auf verbundene Schritte angewendet' : 'Metadata applied to connected nodes')
      : isValid ? (german ? 'Metadaten sind gültig und werden automatisch angewendet' : 'Metadata is valid and applied automatically')
      : (german ? 'Metadaten sind noch nicht gültig' : 'Metadata not valid yet') }}</p>
    <div class="metadata-form-node__browser-storage nodrag">
      <label class="metadata-form-node__remember"
        :title="german ? 'Beim Deaktivieren werden gespeicherte Formulardaten aus diesem Browser gelöscht.' : 'Unchecking deletes saved form data from this browser.'">
        <input type="checkbox" :checked="rememberDraft" @change="rememberChange"
          :aria-description="german ? 'Beim Deaktivieren werden gespeicherte Formulardaten aus diesem Browser gelöscht.' : 'Unchecking deletes saved form data from this browser.'" />
        {{ german ? 'Eingegebene Metadaten in diesem Browser merken' : 'Remember typed metadata in this browser' }}
      </label>
      <button v-if="rememberDraft" type="button" @click="removeSavedDraft">{{ german ? 'Gespeicherte Browserkopie löschen' : 'Delete saved browser copy' }}</button>
      <p v-if="storageError" role="alert">{{ storageError }}</p>
    </div>
    <NodeInfoButton node-type="metadataForm" :language="data.language" />
  </div>
</template>
