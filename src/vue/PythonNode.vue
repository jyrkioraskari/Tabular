<script setup>
import { computed, inject } from 'vue';
import pythonLogo from '../assets/python-logo.svg';
import { DEFAULT_PYTHON_NODE_CODE } from '../services/pythonNodeClient.js';
import { downloadJsonFile } from '../services/nodeExchange.js';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const code = computed(() => typeof props.data.code === 'string' && props.data.code.trim() ? props.data.code : DEFAULT_PYTHON_NODE_CODE);
const hasOutput = computed(() => props.data.pythonOutput !== undefined && props.data.pythonOutput !== null);
const outputPreview = computed(() => hasOutput.value ? JSON.stringify(props.data.pythonOutput, null, 2) : '');
function downloadOutput() {
  if (!hasOutput.value) return;
  const label = String(props.data.label || 'python-node').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadJsonFile(`tabular-python-output-${label}.json`, props.data.pythonOutput);
}
</script>

<template>
  <div class="python-node" :class="{ selected }">
    <div class="python-node__header">
      <img :src="pythonLogo" alt="" class="python-node__icon" />
      <p class="python-node__title">{{ data.label }}</p>
    </div>
    <div v-if="data.trusted === false" class="python-node__untrusted">
      <p>Code imported from a shared file is not run automatically.</p>
      <button type="button" class="python-node__button nodrag" @click="actions.onPythonTrust(id)">Trust and run this code</button>
    </div>
    <textarea class="python-node__editor nodrag" :value="code" spellcheck="false" aria-label="Python node code"
      @input="actions.onPythonCodeChange(id, $event.target.value)" />
    <div class="python-node__actions">
      <button type="button" class="python-node__button nodrag" :disabled="data.pythonStatus === 'running'" @click="actions.onPythonRun(id)">
        {{ data.pythonStatus === 'running' ? 'Running…' : 'Run' }}
      </button>
      <button type="button" class="python-node__button nodrag" :disabled="!hasOutput" @click="downloadOutput">Download output</button>
    </div>
    <p v-if="data.pythonError" class="python-node__error">{{ data.pythonError }}</p>
    <pre v-if="hasOutput" class="python-node__output">{{ outputPreview.length > 4000 ? `${outputPreview.slice(0, 4000)}…` : outputPreview }}</pre>
    <p v-else class="python-node__status">Connect an input node and run the script.</p>
    <NodeInfoButton node-type="pythonScript" :language="data.language" />
  </div>
</template>
