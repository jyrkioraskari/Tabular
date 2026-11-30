<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Handle, Position } from '@xyflow/vue';
import { nodeTypes } from '../App.jsx';
import { FlowHostContext } from '../nodes/FlowHostContext.jsx';

const props = defineProps({
  id: { type: String, required: true },
  type: { type: String, required: true },
  data: { type: Object, default: () => ({}) },
  selected: { type: Boolean, default: false },
});

const host = ref(null);
let reactRoot;

function renderReactNode() {
  if (!reactRoot) return;
  const Component = nodeTypes[props.type];
  if (!Component) return;
  reactRoot.render(React.createElement(
    FlowHostContext.Provider,
    { value: 'vue' },
    React.createElement(Component, {
      id: props.id,
      data: props.data,
      selected: props.selected,
    }),
  ));
}

onMounted(() => {
  reactRoot = createRoot(host.value);
  renderReactNode();
});
watch(() => [props.id, props.type, props.data, props.selected], renderReactNode);
onBeforeUnmount(() => {
  reactRoot?.unmount();
  reactRoot = undefined;
});
</script>

<template>
  <div class="legacy-node-host">
    <Handle v-if="type !== 'tabularFile'" type="target" :position="Position.Left" aria-label="Connect input" />
    <div ref="host" />
    <Handle v-if="!['previewTabular', 'pythonScript'].includes(type)" type="source" :position="Position.Right" aria-label="Connect output" />
  </div>
</template>
