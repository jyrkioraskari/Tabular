import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { queryUnits } from '../services/qudtService.js';
import { localizedUnitRows } from '../services/annotationUnits.js';
import {
  ANNOTATION_MEMORY_EVENT, clearAnnotationMemory, readAnnotationMemory, rememberAnnotationChoice,
} from '../services/annotationMemory.js';
import { loadGroupAnnotations, readGroupMemorySettings, shareGroupAnnotations, writeGroupMemorySettings } from '../services/groupAnnotationMemory.js';
import { deleteBrowserDraft, readBrowserDraft, writeBrowserDraft } from '../services/browserDrafts.js';

const draftPrefix = 'tabular-rdm.column-annotations-draft.v1';

/** Browser drafts, remembered choices, and optional group choices for one Vue node. */
export function useColumnAnnotationMemory({ id, fields, onFieldsChange, language, vocabularyId, workbookKey }) {
  const storageKey = `${draftPrefix}:${id}`;
  const storedDraft = ref(readBrowserDraft(storageKey));
  const rememberAnnotations = computed(() => storedDraft.value?.enabled === true);
  const storageError = ref('');
  const annotationMemory = ref(readAnnotationMemory());
  const localizedUnitLabels = ref({ language: '', labels: {} });
  const groupSettings = ref(readGroupMemorySettings());
  const groupMemory = ref([]);
  const groupMemoryCode = ref('');
  const groupError = ref('');
  const groupBusy = ref(false);
  const groupRefresh = ref(0);
  const availableMemory = computed(() => [
    ...(rememberAnnotations.value ? annotationMemory.value : []).map((item) => ({ ...item, source: 'browser' })),
    ...(groupSettings.value.enabled && groupSettings.value.code === groupMemoryCode.value ? groupMemory.value : [])
      .map((item) => ({ ...item, source: 'group' })),
  ]);
  let saveTimer;
  let pendingFields = null;
  let restoredHeaders = null;

  const refreshMemory = () => { annotationMemory.value = readAnnotationMemory(); };
  onMounted(() => {
    window.addEventListener(ANNOTATION_MEMORY_EVENT, refreshMemory);
    window.addEventListener('storage', refreshMemory);
    window.addEventListener('pagehide', flushPendingAnnotations);
  });
  onBeforeUnmount(() => {
    flushPendingAnnotations();
    window.removeEventListener(ANNOTATION_MEMORY_EVENT, refreshMemory);
    window.removeEventListener('storage', refreshMemory);
    window.removeEventListener('pagehide', flushPendingAnnotations);
  });

  watch(() => [availableMemory.value, language.value], async ([memory, lang], _, onCleanup) => {
    if (!memory.some((item) => item.kind === 'unit')) return;
    let active = true;
    onCleanup(() => { active = false; });
    try {
      const units = await queryUnits();
      if (active) localizedUnitLabels.value = {
        language: lang,
        labels: Object.fromEntries(localizedUnitRows(units, lang).map((unit) =>
          [unit.unit, { label: unit.label, language: unit.labelLanguage }])),
      };
    } catch { /* Suggestions retain their recorded labels. */ }
  }, { immediate: true });

  watch(() => [groupSettings.value.enabled, groupSettings.value.code, groupRefresh.value, workbookKey.value], async (_, __, onCleanup) => {
    if (!groupSettings.value.enabled || groupSettings.value.code.length < 12) {
      groupMemory.value = [];
      groupMemoryCode.value = '';
      return;
    }
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    groupBusy.value = true;
    groupError.value = '';
    try {
      groupMemory.value = await loadGroupAnnotations(groupSettings.value.code, controller.signal);
      groupMemoryCode.value = groupSettings.value.code;
    } catch (cause) {
      if (cause?.name !== 'AbortError') groupError.value = cause?.message || 'Could not load shared choices.';
    } finally { if (!controller.signal.aborted) groupBusy.value = false; }
  }, { immediate: true });

  function changeGroupSettings(next) {
    try {
      writeGroupMemorySettings(next);
      groupSettings.value = next;
      groupError.value = '';
    } catch { groupError.value = 'Group settings could not be saved in this browser.'; }
  }
  function saveAnnotations(nextFields) {
    const draft = { enabled: true, headers: nextFields.map((field) => field.header), fields: nextFields };
    try {
      writeBrowserDraft(storageKey, draft);
      storedDraft.value = draft;
      storageError.value = '';
      return true;
    } catch { storageError.value = 'Column annotations could not be saved in this browser.'; return false; }
  }
  function flushPendingAnnotations() {
    clearTimeout(saveTimer);
    if (pendingFields) { saveAnnotations(pendingFields); pendingFields = null; }
  }

  watch(() => [fields.value, rememberAnnotations.value, storedDraft.value], () => {
    if (!rememberAnnotations.value || !fields.value.length) return;
    const headersKey = JSON.stringify(fields.value.map((field) => field.header));
    if (restoredHeaders === headersKey) return;
    restoredHeaders = headersKey;
    if (JSON.stringify(storedDraft.value?.headers) !== headersKey ||
      !Array.isArray(storedDraft.value?.fields) ||
      fields.value.some((field) => field.description || field.descriptionUri || field.unit || field.unitUri)) return;
    onFieldsChange(id, fields.value.map((field, index) => ({
      ...field,
      description: storedDraft.value.fields[index]?.description ?? '',
      descriptionUri: storedDraft.value.fields[index]?.descriptionUri ?? '',
      descriptionLanguage: storedDraft.value.fields[index]?.descriptionLanguage ?? '',
      unit: storedDraft.value.fields[index]?.unit ?? '',
      unitUri: storedDraft.value.fields[index]?.unitUri ?? '',
      unitLanguage: storedDraft.value.fields[index]?.unitLanguage ?? '',
    })));
  }, { immediate: true });

  function commitFields(nextFields, selectionMeta = {}) {
    const newChoices = [];
    nextFields.forEach((next, index) => {
      const labels = selectionMeta.byIndex?.[index] || selectionMeta;
      const previous = fields.value[index] || {};
      const source = { header: next.header, description: previous.description || next.description };
      if (next.descriptionUri && next.descriptionUri !== previous.descriptionUri) newChoices.push({
        ...source, kind: 'meaning', uri: next.descriptionUri,
        label: labels.meaningLabel || next.description,
        language: next.descriptionLanguage || language.value,
        vocabularyId: labels.vocabularyId || vocabularyId.value,
      });
      if (next.unitUri && next.unitUri !== previous.unitUri) newChoices.push({
        ...source, kind: 'unit', uri: next.unitUri,
        label: labels.unitLabel || next.unit,
        language: next.unitLanguage || language.value,
      });
    });
    if (rememberAnnotations.value) newChoices.forEach((choice) => {
      try { rememberAnnotationChoice({ ...choice, originNodeId: id }); }
      catch { storageError.value = 'Applied annotation could not be remembered in this browser.'; }
    });
    if (groupSettings.value.enabled && groupSettings.value.code.length >= 12 && newChoices.length) {
      shareGroupAnnotations(groupSettings.value.code, newChoices)
        .then((records) => { groupMemory.value = records; groupMemoryCode.value = groupSettings.value.code; groupError.value = ''; })
        .catch((cause) => { groupError.value = cause?.message || 'Could not share the applied choice.'; });
    }
    onFieldsChange(id, nextFields);
    if (rememberAnnotations.value) {
      pendingFields = nextFields;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flushPendingAnnotations, 400);
    }
  }
  function removeSavedAnnotations() {
    clearTimeout(saveTimer);
    pendingFields = null;
    try {
      deleteBrowserDraft(storageKey);
      clearAnnotationMemory();
      storedDraft.value = null;
      storageError.value = '';
    } catch { storageError.value = 'Saved annotations could not be removed from this browser.'; }
  }
  function handleRememberChange(event) {
    if (!event.target.checked) { removeSavedAnnotations(); return; }
    restoredHeaders = JSON.stringify(fields.value.map((field) => field.header));
    if (!saveAnnotations(fields.value)) return;
    try {
      fields.value.forEach((field) => {
        const source = { header: field.header, description: field.description, originNodeId: id };
        if (field.descriptionUri) rememberAnnotationChoice({ ...source, kind: 'meaning', uri: field.descriptionUri,
          label: field.description || field.descriptionUri, language: field.descriptionLanguage || language.value,
          vocabularyId: vocabularyId.value });
        if (field.unitUri) rememberAnnotationChoice({ ...source, kind: 'unit', uri: field.unitUri,
          label: field.unit || field.unitUri, language: field.unitLanguage || language.value });
      });
    } catch { storageError.value = 'Existing choices could not be remembered in this browser.'; }
  }
  function refreshGroupChoices() { groupRefresh.value += 1; }
  async function shareSavedChoices() {
    groupBusy.value = true;
    try {
      groupMemory.value = await shareGroupAnnotations(groupSettings.value.code, annotationMemory.value);
      groupMemoryCode.value = groupSettings.value.code;
      groupError.value = '';
    } catch (cause) { groupError.value = cause?.message || 'Could not share browser choices.'; }
    finally { groupBusy.value = false; }
  }
  return { rememberAnnotations, storageError, annotationMemory, localizedUnitLabels,
    groupSettings, groupBusy, groupError, availableMemory, commitFields, handleRememberChange,
    changeGroupSettings, refreshGroupChoices, shareSavedChoices };
}
