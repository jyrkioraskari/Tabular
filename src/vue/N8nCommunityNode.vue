<script setup>
import { computed, inject } from 'vue';
import { downloadJsonFile } from '../services/nodeExchange.js';
import n8nCommunityIcon from '../assets/n8n-community.svg';
import NodeInfoButton from './NodeInfoButton.vue';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const name = computed(() => props.data.communityNodeName || '');
const inputs = computed(() => actions.value.getN8nInputs?.(props.id) ?? {});
const inputPreview = computed(() => JSON.stringify(inputs.value, null, 2));
const hasOutput = computed(() => props.data.n8nOutput !== undefined && props.data.n8nOutput !== null);
const preview = computed(() => hasOutput.value ? JSON.stringify(props.data.n8nOutput, null, 2) : '');
const setConfig = (key, value) => actions.value.onN8nConfigChange(props.id, { [key]: value });
function downloadOutput() {
  if (!hasOutput.value) return;
  const slug = String(name.value || 'community-node').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadJsonFile(`tabular-n8n-${slug}.json`, props.data.n8nOutput);
}
</script>

<template>
  <div class="n8n-community-node" :class="{ selected }">
    <div class="n8n-community-node__header">
      <img class="n8n-community-node__mark" :src="n8nCommunityIcon" alt="" />
      <div><p class="n8n-community-node__title">{{ name || data.label || 'n8n community node' }}</p>
        <p class="n8n-community-node__subtitle">Runs in your n8n workflow</p></div>
    </div>
    <label class="n8n-community-node__field nodrag">Community node name
      <input :value="name" placeholder="e.g. Corporate Memory" @input="setConfig('communityNodeName', $event.target.value)" />
    </label>
    <label class="n8n-community-node__field nodrag">npm package
      <input :value="data.communityPackage || ''" placeholder="e.g. @eccenca/n8n-nodes-corporate-memory"
        @input="setConfig('communityPackage', $event.target.value)" />
    </label>
    <label class="n8n-community-node__field nodrag">n8n webhook URL
      <input type="url" :value="data.webhookUrl || ''" placeholder="http://localhost:5678/webhook/..."
        @input="setConfig('webhookUrl', $event.target.value)" />
    </label>
    <details class="n8n-community-node__advanced nodrag"><summary>Webhook authentication</summary>
      <label class="n8n-community-node__field">Header name
        <input :value="data.authHeaderName || ''" placeholder="Authorization"
          @input="setConfig('authHeaderName', $event.target.value)" />
      </label>
      <label class="n8n-community-node__field">Header value
        <input type="password" :value="data.authHeaderValue || ''" autocomplete="off"
          @input="setConfig('authHeaderValue', $event.target.value)" />
      </label>
    </details>
    <p class="n8n-community-node__hint">Connect inputs, then run the n8n webhook. Tabular sends a JSON snapshot of those inputs.</p>
    <details class="n8n-community-node__advanced nodrag">
      <summary>Data to send ({{ Object.keys(inputs).length }} connected {{ Object.keys(inputs).length === 1 ? 'node' : 'nodes' }})</summary>
      <pre class="n8n-community-node__output">{{ inputPreview.length > 4000 ? `${inputPreview.slice(0, 4000)}…` : inputPreview }}</pre>
    </details>
    <div class="n8n-community-node__actions">
      <button type="button" class="nodrag" :disabled="data.n8nStatus === 'running' || !name.trim() || !data.webhookUrl?.trim()"
        @click="actions.onN8nRun(id)">{{ data.n8nStatus === 'running' ? 'Running…' : `Run ${name || 'community node'}` }}</button>
      <button type="button" class="nodrag" :disabled="!hasOutput" @click="downloadOutput">Download result</button>
    </div>
    <p v-if="data.n8nStatus === 'running'" role="status">Waiting for n8n…</p>
    <p v-if="data.n8nStatus === 'done'" role="status">n8n returned a result.</p>
    <p v-if="data.n8nError" class="n8n-community-node__error" role="alert">{{ data.n8nError }}</p>
    <pre v-if="hasOutput" class="n8n-community-node__output">{{ preview.length > 4000 ? `${preview.slice(0, 4000)}…` : preview }}</pre>
    <NodeInfoButton node-type="n8nCommunity" :language="data.language" />
  </div>
</template>
