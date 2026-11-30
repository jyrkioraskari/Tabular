<script setup>
import { computed, inject, ref, watch } from 'vue';
import roCrateLogo from '../assets/RO-Crate.png';
import { configuredDatasetLicense, createROCratePackage } from '../services/roCrateExport.js';
import { countTurtleTriplesInWorker } from '../services/rdfTripleCountService.js';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const german = computed(() => props.data.language === 'de');
const tripleCount = ref(0);
const rdfStatus = ref('');
const rdfError = ref('');
const downloadError = ref('');
const configuredLicense = computed(() => configuredDatasetLicense(props.data.sheets));
const chosenLicense = computed(() => configuredLicense.value || props.data.datasetLicense || '');
const turtleContent = computed(() => props.data.jsonLdContent?.jsonLd?.trim() || '');
const pendingStatus = computed(() => {
  const inputs = props.data.pendingRdfInputs ?? [];
  if (!inputs.length) return '';
  const names = inputs.length === 1 ? inputs[0].replace(/ 1$/, '') : inputs.join(', ');
  return german.value ? `Warten auf ${names}.` : `Waiting for ${names}.`;
});
const displayStatus = computed(() => turtleContent.value
  ? [rdfStatus.value, pendingStatus.value].filter(Boolean).join(' ')
  : pendingStatus.value || (german.value ? 'Eingang verbinden, um ein RO-Crate zu erstellen.' : 'Connect an input to build an RO-Crate.'));
const canDownload = computed(() => Boolean(turtleContent.value && chosenLicense.value));

watch(turtleContent, async (content, _, onCleanup) => {
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  if (!content) { tripleCount.value = 0; rdfError.value = ''; rdfStatus.value = ''; return; }
  rdfStatus.value = 'Checking RDF in background...';
  rdfError.value = '';
  try {
    tripleCount.value = await countTurtleTriplesInWorker(content, { signal: controller.signal });
    rdfStatus.value = '';
  } catch (cause) {
    if (cause?.name === 'AbortError') return;
    tripleCount.value = 0;
    rdfError.value = cause?.message || 'Unable to load RDF content.';
    rdfStatus.value = '';
  }
}, { immediate: true });

async function downloadCrate() {
  if (!canDownload.value) return;
  downloadError.value = '';
  try {
    const cratePackage = await createROCratePackage({
      jsonLdContent: props.data.jsonLdContent, sheets: props.data.sheets,
      columnDescriptions: props.data.csvwColumnDescriptions, sourceFile: props.data.sourceFile,
      selectedSheetName: props.data.selectedSheetName, datasetLicense: chosenLicense.value,
    });
    const url = URL.createObjectURL(cratePackage.blob);
    const link = document.createElement('a');
    link.href = url; link.download = cratePackage.fileName;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  } catch (cause) {
    downloadError.value = cause?.message || 'Could not create the RO-Crate.';
  }
}
</script>

<template>
  <div class="ro-crate-node" :class="{ selected }">
    <div class="ro-crate-node__header"><img :src="roCrateLogo" alt="" class="ro-crate-node__icon" />
      <p class="ro-crate-node__title">{{ data.label }}</p></div>
    <p class="rdf-node__count">{{ tripleCount }} {{ german ? 'Tripel im RO-Crate' : 'triples in RO-Crate' }}</p>
    <p v-if="displayStatus" class="ro-crate-node__status">{{ displayStatus }}</p>
    <p v-if="rdfError" class="rdf-node__error">{{ rdfError }}</p>
    <p v-if="configuredLicense" class="ro-crate-node__status">{{ german ? 'Datenlizenz aus export_config:' : 'Dataset licence from export_config:' }} {{ configuredLicense }}</p>
    <label v-else class="ro-crate-node__license nodrag">{{ german ? 'Datenlizenz' : 'Dataset licence' }}
      <select :value="data.datasetLicense || ''" @change="actions.onDatasetLicenseChange(id, $event.target.value)">
        <option value="">{{ german ? 'Lizenz auswählen' : 'Choose a licence' }}</option>
        <option value="CC BY 4.0">CC BY 4.0</option>
        <option value="unspecified">{{ german ? 'Nicht angegeben (keine Lizenzerklärung)' : 'Unspecified (omit licence claim)' }}</option>
      </select>
    </label>
    <p v-if="!chosenLicense" class="ro-crate-node__status">{{ german ? 'Vor dem Export oder Hochladen eine Datenlizenz auswählen.' : 'Choose a dataset licence before export or upload.' }}</p>
    <p v-if="downloadError" class="rdf-node__error" role="alert">{{ downloadError }}</p>
    <button type="button" class="ro-crate-node__button nodrag" :disabled="!canDownload" @click="downloadCrate">
      {{ german ? 'RO-Crate herunterladen' : 'Download RO-Crate' }}
    </button>
    <NodeInfoButton node-type="roCrate" :language="data.language" />
  </div>
</template>
