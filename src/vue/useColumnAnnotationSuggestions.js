import { computed, ref, watch } from 'vue';
import { suggestMeanings } from '../services/annotationSuggestions.js';
import { suggestUnit } from '../services/annotationUnits.js';
import { annotationInputFingerprint, buildColumnAnnotationQuery, canRetrieveDescriptionMeaning } from '../services/columnAnnotationQuery.js';

/** Automatic proposals; stale asynchronous results cannot replace newer evidence. */
export function useColumnAnnotationSuggestions({ fields, workbookKey, sheetName, vocabularyId,
  hasTerminologyInput, quantityKind, language }) {
  const review = ref({});
  const loading = ref(false);
  const error = ref('');
  let epoch = 0;
  let controller;
  const fingerprint = computed(() => annotationInputFingerprint({
    fields: fields.value, workbookKey: workbookKey.value, sheetName: sheetName.value,
    vocabularyId: hasTerminologyInput.value ? vocabularyId.value : '', language: language.value,
    quantityKind: quantityKind.value,
  }));
  function invalidate() {
    epoch += 1;
    controller?.abort();
    review.value = {};
    loading.value = false;
    error.value = '';
  }
  async function retry() {
    const requestKey = fingerprint.value;
    const requestEpoch = ++epoch;
    controller?.abort();
    controller = new AbortController();
    const active = controller;
    review.value = {};
    error.value = '';
    loading.value = true;
    try {
      for (let index = 0; index < fields.value.length; index += 1) {
        const field = fields.value[index];
        const query = buildColumnAnnotationQuery(fields.value, index, sheetName.value);
        if (!query.description.trim()) continue;
        const [meaningResult, unitResult] = await Promise.allSettled([
          canRetrieveDescriptionMeaning(query, hasTerminologyInput.value)
            ? suggestMeanings(query, { ontologyId: vocabularyId.value || undefined,
              language: language.value, signal: active.signal })
            : Promise.resolve({ candidates: [], source: 'none', ambiguous: false }),
          field.unitUri ? Promise.resolve(null)
            : suggestUnit({ ...query, quantityKind: quantityKind.value, language: language.value }),
        ]);
        if (active.signal.aborted || requestEpoch !== epoch) return;
        const meaning = meaningResult.status === 'fulfilled' ? meaningResult.value
          : { candidates: [], source: 'unavailable', ambiguous: false };
        const unit = unitResult.status === 'fulfilled' ? unitResult.value : null;
        const failed = [meaningResult, unitResult].find((result) => result.status === 'rejected');
        if (failed) error.value = failed.reason?.message || 'Could not generate some annotations. Retry.';
        review.value = { ...review.value, [index]: {
          meaning, unit, description: field.description, inputKey: requestKey,
          error: meaningResult.status === 'rejected' ? (meaningResult.reason?.message || 'Glossary retrieval failed.') : '',
        } };
      }
    } catch (cause) {
      if (cause?.name !== 'AbortError' && requestEpoch === epoch) error.value = cause?.message || 'Could not generate annotations. Retry.';
    } finally { if (requestEpoch === epoch) loading.value = false; }
  }
  watch(fingerprint, (_, __, onCleanup) => {
    invalidate();
    if (!fields.value.some((field) => String(field.header || '').trim() || String(field.description || '').trim())) return;
    const timer = setTimeout(() => void retry(), 650);
    onCleanup(() => { clearTimeout(timer); controller?.abort(); });
  }, { immediate: true });
  function dismiss(index, part) {
    const existing = review.value[index];
    if (!existing) return;
    const updated = { ...existing, [part]: null };
    const next = { ...review.value };
    if (!updated.unit && !updated.meaning?.candidates?.length) delete next[index];
    else next[index] = updated;
    review.value = next;
  }
  return { review, fingerprint, loading, error, retry, invalidate, dismiss };
}
