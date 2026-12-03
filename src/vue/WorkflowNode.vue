<script setup>
import { computed } from 'vue';
import { Handle, Position } from '@xyflow/vue';
import { workflowNodeLabels, supportedPreviewTypes } from './workflowCatalog.js';

const props = defineProps({
  id: { type: String, required: true },
  type: { type: String, required: true },
  data: { type: Object, default: () => ({}) },
  selected: { type: Boolean, default: false },
});

const label = computed(() => props.data?.label || workflowNodeLabels[props.type] || props.type);
const isInteractive = computed(() => supportedPreviewTypes.includes(props.type));
</script>

<template>
  <article class="workflow-node" :class="{ 'workflow-node--selected': selected }" :aria-label="label">
    <Handle v-if="type !== 'tabularFile'" type="target" :position="Position.Left" />
    <header class="workflow-node__header">
      <span class="workflow-node__mark" aria-hidden="true">{{ label.slice(0, 1).toUpperCase() }}</span>
      <span class="workflow-node__heading">{{ label }}</span>
    </header>
    <p class="workflow-node__meta">{{ workflowNodeLabels[type] || type }}</p>
    <p class="workflow-node__hint">
      {{ isInteractive ? 'Select to inspect this step' : 'Workflow step preview' }}
    </p>
    <Handle v-if="type !== 'previewTabular'" type="source" :position="Position.Right" />
  </article>
</template>
