<script setup>
import { computed, ref } from 'vue';
import { instructions } from './nodeInstructions.js';

const props = defineProps({
  nodeType: { type: String, required: true },
  language: { type: String, default: 'en' },
});
const isOpen = ref(false);
const content = computed(() => instructions[props.nodeType]?.[props.language]
  ?? instructions[props.nodeType]?.en
  ?? { title: props.language === 'de' ? 'Knotenhilfe' : 'Node help', steps: [] });
</script>

<template>
  <button type="button" class="node-info-button nodrag" :aria-label="content.title" :title="content.title"
    @click.stop="isOpen = true">i</button>
  <Teleport to="body">
    <div v-if="isOpen" class="node-info-modal nodrag nopan" role="dialog" aria-modal="true"
      :aria-labelledby="`node-info-title-${nodeType}`" @pointerdown.stop>
      <div class="node-info-modal__backdrop" @click="isOpen = false" />
      <div class="node-info-modal__panel">
        <h2 :id="`node-info-title-${nodeType}`">{{ content.title }}</h2>
        <ol><li v-for="step in content.steps" :key="step">{{ step }}</li></ol>
        <button type="button" class="node-info-modal__close" @click="isOpen = false">
          {{ language === 'de' ? 'Schliessen' : 'Close' }}
        </button>
      </div>
    </div>
  </Teleport>
</template>
