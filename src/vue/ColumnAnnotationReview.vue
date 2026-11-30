<script setup>
import { computed } from 'vue';
import { findRememberedAnnotations } from '../services/annotationMemory.js';

const props = defineProps({
  selectedIndex: Number, rows: { type: Array, default: () => [] }, loading: Boolean,
  error: String, fields: { type: Array, required: true }, review: { type: Object, required: true },
  fingerprint: String, memory: { type: Array, default: () => [] }, vocabularyId: String,
  language: String,
});
const emit = defineEmits(['retry', 'apply-remembered', 'apply-meaning', 'apply-unit', 'dismiss-meaning', 'clear-meaning']);
const german = computed(() => props.language === 'de');
const field = computed(() => props.fields[props.selectedIndex]);
const current = computed(() => {
  const result = props.review[props.selectedIndex];
  return result?.inputKey === props.fingerprint && result.description === field.value?.description ? result : null;
});
const choices = computed(() => {
  if (!field.value) return [];
  const remembered = findRememberedAnnotations(field.value, props.memory, { vocabularyId: props.vocabularyId });
  return [remembered.meaning, remembered.unit].filter((choice) => choice &&
    (choice.kind === 'meaning' ? field.value.descriptionUri !== choice.uri : field.value.unitUri !== choice.uri));
});
const values = computed(() => props.rows.map((row) => row?.[props.selectedIndex])
  .filter((value) => value !== '' && value != null).slice(0, 5));
function unitComparison(candidate) {
  const candidateUnit = typeof candidate.unitLabel === 'string' ? candidate.unitLabel
    : typeof candidate.unit === 'string' ? candidate.unit : '';
  const recorded = field.value?.unit || '';
  return candidateUnit && recorded
    ? candidateUnit === recorded ? `Recorded ${recorded}; candidate ${candidateUnit}` : `Conflict: recorded ${recorded}; candidate ${candidateUnit}`
    : `Missing candidate unit${recorded ? `; recorded ${recorded}` : ' and recorded unit'}`;
}
</script>

<template>
  <aside v-if="!field" class="column-description-node__proposal-scroll nodrag nopan" :aria-label="german ? 'Spaltenprüfung' : 'Column review'">
    <p>{{ german ? 'Spalte auswählen, um passende Glossarbegriffe zu prüfen.' : 'Select a column to review its glossary terms.' }}</p>
  </aside>
  <aside v-else class="column-description-node__proposal-scroll nodrag nopan nowheel" role="region"
    :aria-label="`${german ? 'Prüfen' : 'Review'} ${field.header || `${german ? 'Spalte' : 'column'} ${selectedIndex + 1}`}`" tabindex="0">
    <h3>{{ german ? 'Welcher Begriff passt zu dieser Spalte und warum?' : 'Which term fits this column, and why?' }}</h3>
    <section class="column-description-node__review">
      <h4>{{ german ? 'Ausgangsspalte' : 'Source column' }}</h4>
      <dl>
        <dt>{{ german ? 'Ursprüngliche Überschrift' : 'Original header' }}</dt><dd>{{ field.header || (german ? '(leer)' : '(blank)') }}</dd>
        <dt>{{ german ? 'Beschreibung' : 'Description' }}</dt><dd>{{ field.description || (german ? 'Nicht angegeben' : 'Not supplied') }}</dd>
        <dt>{{ german ? 'Erfasste Einheit' : 'Recorded unit' }}</dt><dd>{{ field.unit || (german ? 'Nicht angegeben' : 'Not supplied') }}</dd>
        <dt>{{ german ? 'Beispielwerte' : 'Representative values' }}</dt><dd>{{ values.length ? values.map(String).join(', ') : (german ? 'Nicht verfügbar' : 'Not available') }}</dd>
      </dl>
    </section>
    <section class="column-description-node__review">
      <h4>{{ german ? 'Entscheidung' : 'Decision' }}</h4>
      <p v-if="field.descriptionUri">{{ german ? 'Übernommene Kennung:' : 'Accepted identifier:' }} <code>{{ field.descriptionUri }}</code></p>
      <p v-else>{{ german ? 'Noch offen' : 'Unresolved' }}</p>
      <button v-if="field.descriptionUri" type="button" @click="emit('clear-meaning', selectedIndex)">{{ german ? 'Übernommenen Begriff entfernen' : 'Clear accepted term' }}</button>
      <button type="button" @click="emit('dismiss-meaning')">{{ german ? 'Offen lassen und zu den Spalten zurückkehren' : 'Leave unresolved and return to columns' }}</button>
    </section>
    <section class="column-description-node__review">
      <h4>{{ german ? 'Begriffsvorschläge' : 'Candidate terms' }}</h4>
      <p v-if="!String(field.description || '').trim()">{{ german ? 'Beschreibung eingeben, um Glossarvorschläge abzurufen. Manuelle Annotationen bleiben in der Tabelle möglich.' : 'Add a description to retrieve glossary suggestions. Manual annotation remains available in the table.' }}</p>
      <p v-else-if="current?.error" role="alert">{{ german ? 'Glossarsuche fehlgeschlagen:' : 'Glossary retrieval failed:' }} {{ current.error }} <button type="button" @click="emit('retry')">{{ german ? 'Glossarsuche wiederholen' : 'Retry glossary retrieval' }}</button></p>
      <template v-else-if="current">
        <p>{{ german ? 'Quelle:' : 'Source:' }} {{ current.meaning?.source || 'Glossary' }}</p>
        <div v-if="current.meaning?.candidates?.length" class="column-description-node__candidate-list">
          <article v-for="candidate in current.meaning.candidates" :key="candidate.iri" class="column-description-node__review-candidate">
            <dl>
              <dt>Preferred label</dt><dd>{{ candidate.label || 'Not supplied' }}</dd>
              <dt>Definition</dt><dd>{{ candidate.definition || 'Not supplied' }}</dd>
              <dt>Vocabulary</dt><dd>{{ candidate.ontologyPrefix || candidate.ontologyId || 'Not supplied' }}</dd>
              <dt>Identifier</dt><dd><a v-if="/^https?:\/\//i.test(candidate.iri || '')" :href="candidate.iri" target="_blank" rel="noreferrer">{{ candidate.curie || candidate.iri }}</a><template v-else>{{ candidate.curie || candidate.iri || 'Not supplied' }}</template></dd>
              <dt>Evidence</dt><dd v-if="candidate.reason">Column description: “{{ field.description }}”<br />{{ candidate.supported === false ? 'Conflicting or insufficient evidence' : 'Supporting evidence' }}: {{ candidate.reason }}</dd><dd v-else>No candidate-specific explanation available.</dd>
              <dt>Unit comparison</dt><dd>{{ unitComparison(candidate) }}</dd>
            </dl>
            <button type="button" :disabled="field.descriptionUri === candidate.iri || candidate.supported === false" @click="emit('apply-meaning', selectedIndex, candidate)">
              {{ field.descriptionUri === candidate.iri ? 'Accepted term' : field.descriptionUri ? `Replace with ${candidate.label}` : `Accept ${candidate.label}` }}
            </button>
          </article>
        </div>
        <p v-else>{{ german ? 'Keine passenden Glossarbegriffe gefunden. Eine manuelle Annotation ist weiterhin in der Tabelle möglich.' : 'No matching glossary terms were returned. Manual annotation remains available in the table.' }}</p>
      </template>
      <p v-else-if="loading" role="status">{{ german ? 'Glossarbegriffe werden gesucht…' : 'Searching glossary terms…' }}</p>
      <p v-else-if="error" role="alert">{{ german ? 'Glossarsuche fehlgeschlagen:' : 'Glossary retrieval failed:' }} {{ error }} <button type="button" @click="emit('retry')">{{ german ? 'Glossarsuche wiederholen' : 'Retry glossary retrieval' }}</button></p>
      <p v-else>{{ german ? 'Glossarvorschläge stehen noch aus.' : 'Glossary suggestions are pending.' }}</p>
    </section>
    <section v-if="current?.unit" class="column-description-node__review"><h4>Suggested unit</h4><p>{{ current.unit.unit.label }}: {{ current.unit.reason }}</p><button type="button" :disabled="field.unitUri === current.unit.unit.unit" @click="emit('apply-unit', selectedIndex, current.unit)">Accept suggested unit</button></section>
    <section v-if="choices.length" class="column-description-node__review"><h4>Previously used choices</h4><div v-for="choice in choices" :key="`${choice.kind}-${choice.uri}`"><p>{{ choice.kind }}: {{ choice.label || choice.uri }}</p><button type="button" @click="emit('apply-remembered', selectedIndex, choice)">Accept {{ choice.label || choice.uri }}</button></div></section>
  </aside>
</template>
