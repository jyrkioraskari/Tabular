import { computed, ref, watch } from 'vue';
import { searchConceptOptions, searchUnitOptions } from '../services/annotationAutocomplete.js';

/** Search concepts or units for the focused column editor. */
export function useAnnotationAutocomplete({ fields, hasTerminologyInput, unitInput, vocabularyId, language }) {
  const activeField = ref(null);
  const suggestions = ref([]);
  const loading = ref(false);
  const error = ref('');
  let skipNextSearch = false;
  const query = computed(() => activeField.value
    ? String(fields.value[activeField.value.index]?.[activeField.value.kind] ?? '').trim() : '');
  watch(() => [activeField.value, query.value, hasTerminologyInput.value, unitInput.value?.quantityKindFilter, vocabularyId.value, language.value],
    (_, __, onCleanup) => {
      suggestions.value = [];
      loading.value = false;
      error.value = '';
      if (skipNextSearch) { skipNextSearch = false; return; }
      const active = activeField.value;
      if (!active || query.value.length < 2 || (active.kind === 'description' && !hasTerminologyInput.value)) return;
      const controller = new AbortController();
      const timer = setTimeout(async () => {
        loading.value = true;
        try {
          const result = active.kind === 'description'
            ? await searchConceptOptions(query.value, { language: language.value, vocabularyId: vocabularyId.value,
              limit: 8, signal: controller.signal })
            : await searchUnitOptions(query.value, { language: language.value,
              quantityKindFilter: unitInput.value?.quantityKindFilter || '' });
          if (!controller.signal.aborted) suggestions.value = result.slice(0, 8);
        } catch (cause) {
          if (!controller.signal.aborted && cause?.name !== 'AbortError') error.value = cause?.message || 'Could not load suggestions.';
        } finally { if (!controller.signal.aborted) loading.value = false; }
      }, 300);
      onCleanup(() => { clearTimeout(timer); controller.abort(); });
    });
  function begin(index, kind) {
    activeField.value = kind === 'description' && !hasTerminologyInput.value ? null : { index, kind };
  }
  function close() { activeField.value = null; }
  function markApplied() { skipNextSearch = true; suggestions.value = []; }
  return { activeField, suggestions, loading, error, begin, close, markApplied };
}
