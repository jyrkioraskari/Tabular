<script setup>
import { Handle, Position } from '@xyflow/vue';
import ColumnDescriptionNode from './ColumnDescriptionNode.vue';
import PreviewTabularDataNode from './PreviewTabularDataNode.vue';
import PythonNode from './PythonNode.vue';
import N8nCommunityNode from './N8nCommunityNode.vue';
import QuantityKindNode from './QuantityKindNode.vue';
import UnitNode from './UnitNode.vue';
import TabularFileNode from './TabularFileNode.vue';
import ROCrateNode from './ROCrateNode.vue';
import TerminologyNode from './TerminologyNode.vue';
import MetadataProfileSearchNode from './MetadataProfileSearchNode.vue';
import MetadataFormNode from './MetadataFormNode.vue';
import CoscineNode from './CoscineNode.vue';
import CoscineDownloadNode from './CoscineDownloadNode.vue';

defineProps({
  id: { type: String, required: true },
  type: { type: String, required: true },
  data: { type: Object, required: true },
  selected: Boolean,
});
const vueNodes = {
  columnDescription: ColumnDescriptionNode,
  headerSchema: ColumnDescriptionNode,
  previewTabular: PreviewTabularDataNode,
  pythonScript: PythonNode,
  n8nCommunity: N8nCommunityNode,
  quantityKind: QuantityKindNode,
  unit: UnitNode,
  tabularFile: TabularFileNode,
  roCrate: ROCrateNode,
  terminology: TerminologyNode,
  profileSearch: MetadataProfileSearchNode,
  metadataForm: MetadataFormNode,
  coscine: CoscineNode,
  coscineDownload: CoscineDownloadNode,
};
</script>

<template>
  <div class="flow-node-host">
    <Handle v-if="!['tabularFile', 'coscineDownload', 'terminology', 'profileSearch', 'quantityKind'].includes(type)" type="target" :position="Position.Left" aria-label="Connect input" />
    <component :is="vueNodes[type]" :id="id" :type="type" :data="data" :selected="selected" />
    <Handle v-if="!['previewTabular', 'pythonScript'].includes(type)" type="source" :position="Position.Right" aria-label="Connect output" />
  </div>
</template>
