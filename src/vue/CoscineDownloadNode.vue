<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue';
import coscineLogo from '../assets/coscine_rgb.svg';
import { coscineDownloadService } from '../services/coscineDownload.js';
import { coscineApiToken } from '../services/coscineToken.js';

const props = defineProps({ id: { type: String, required: true }, data: { type: Object, required: true }, selected: Boolean });
const actions = inject('workflowActions');
const apiToken = coscineApiToken;
const resources = ref([]);
const files = ref([]);
const resourceKey = ref('');
const filePath = ref(props.data.locator?.path || '');
const status = ref('idle');
const error = ref('');
let generation = 0;
let downloadController = null;

const projects = computed(() => {
  const grouped = new Map();
  for (const resource of resources.value) {
    const group = grouped.get(resource.projectId) || { id: resource.projectId, name: resource.projectName, resources: [] };
    group.resources.push(resource);
    grouped.set(resource.projectId, group);
  }
  return [...grouped.values()];
});
const selectedResource = computed(() => resources.value.find((item) =>
  `${item.projectId}:${item.resourceId}` === resourceKey.value));

function clearPending() {
  generation += 1;
  downloadController?.abort();
  downloadController = null;
}
function locatorFor(path = '') {
  const resource = selectedResource.value;
  return resource ? { projectId: resource.projectId, resourceId: resource.resourceId,
    projectName: resource.projectName, resourceName: resource.resourceName, path } : null;
}

async function loadResources() {
  clearPending();
  const request = generation;
  resources.value = [];
  files.value = [];
  status.value = 'loading';
  error.value = '';
  actions.value.onCoscineDownloadSelection(props.id, props.data.locator ?? null);
  try {
    const result = await coscineDownloadService.fetchResourceOptions(apiToken.value);
    if (request !== generation) return;
    resources.value = result.resources;
    const saved = props.data.locator;
    resourceKey.value = saved && result.resources.some((item) =>
      item.projectId === saved.projectId && item.resourceId === saved.resourceId)
      ? `${saved.projectId}:${saved.resourceId}` : '';
    status.value = 'idle';
    if (resourceKey.value) await loadFiles(false);
  } catch (cause) {
    if (request !== generation) return;
    status.value = 'error';
    error.value = cause?.message || 'Could not load resources.';
  }
}

async function loadFiles(clearSelection = true) {
  clearPending();
  const request = generation;
  files.value = [];
  error.value = '';
  const savedPath = clearSelection ? '' : props.data.locator?.path || '';
  filePath.value = savedPath;
  actions.value.onCoscineDownloadSelection(props.id, locatorFor(savedPath));
  if (!selectedResource.value) { status.value = 'idle'; return; }
  status.value = 'loading';
  try {
    const result = await coscineDownloadService.fetchResourceDetails(apiToken.value, selectedResource.value);
    if (request !== generation) return;
    files.value = result.files;
    if (savedPath && !files.value.some((item) => item.path === savedPath)) filePath.value = '';
    status.value = 'idle';
  } catch (cause) {
    if (request !== generation) return;
    status.value = 'error';
    error.value = cause?.message || 'Could not load files.';
  }
}

async function selectFile(path = filePath.value) {
  clearPending();
  const request = generation;
  filePath.value = path;
  const locator = locatorFor(path);
  actions.value.onCoscineDownloadSelection(props.id, locator);
  error.value = '';
  if (!path || !locator) { status.value = 'idle'; return; }
  status.value = 'loading';
  downloadController = new AbortController();
  try {
    // Coscine_Client downloadSearchFile: service.downloadFile(...), response.blob().
    const response = await coscineDownloadService.downloadFile(apiToken.value, {
      projectId: locator.projectId, resourceId: locator.resourceId, path,
      signal: downloadController.signal,
    });
    const blob = await response.blob();
    if (request !== generation) return;
    const basename = path.split('/').pop() || 'download';
    const file = new File([blob], basename, { type: blob.type || response.headers.get('content-type') || '' });
    await actions.value.onCoscineDownloadReady(props.id, locator, file);
    if (request === generation) status.value = 'ready';
  } catch (cause) {
    if (request !== generation) return;
    status.value = 'error';
    error.value = cause?.message || 'Could not download file.';
    actions.value.onCoscineDownloadError(props.id, locator, error.value);
  }
}

function logout() {
  clearPending();
  apiToken.value = '';
  resources.value = [];
  files.value = [];
  resourceKey.value = '';
  filePath.value = '';
  status.value = 'idle';
  error.value = '';
  actions.value.onCoscineDownloadSelection(props.id, null);
}
watch(apiToken, () => {
  if (!apiToken.value.trim()) logout();
  else if (resources.value.length) {
    clearPending();
    resources.value = [];
    files.value = [];
    status.value = 'idle';
    actions.value.onCoscineDownloadSelection(props.id, null);
  }
});
onBeforeUnmount(clearPending);
</script>

<template>
  <div class="coscine-download-node" :class="{ selected }">
    <div class="coscine-download-node__heading"><img :src="coscineLogo" alt="" /><strong>Download</strong></div>
    <label class="nodrag nopan">Coscine API token <input v-model="apiToken" type="password" autocomplete="off" /></label>
    <div class="coscine-download-node__actions">
      <button type="button" class="nodrag nopan" :disabled="!apiToken.trim() || status === 'loading'" @click="loadResources">Load resources</button>
      <button type="button" class="nodrag nopan" @click="logout">Log out</button>
    </div>
    <label v-if="resources.length" class="nodrag nopan">Resource
      <select v-model="resourceKey" @change="loadFiles(true)">
        <option value="">Select a resource</option>
        <optgroup v-for="project in projects" :key="project.id" :label="project.name">
          <option v-for="resource in project.resources" :key="resource.resourceId"
            :value="`${resource.projectId}:${resource.resourceId}`">{{ resource.resourceName }}{{ resource.resourceType ? ` (${resource.resourceType})` : '' }}</option>
        </optgroup>
      </select>
    </label>
    <p v-if="selectedResource" class="coscine-download-node__context">{{ selectedResource.projectName }}</p>
    <label v-if="selectedResource && files.length" class="nodrag nopan">File
      <select v-model="filePath" @change="selectFile()">
        <option value="">Select a file</option>
        <option v-for="file in files" :key="file.path" :value="file.path">{{ file.path }}</option>
      </select>
    </label>
    <p v-if="selectedResource && !files.length && status === 'idle'">No files available in this resource.</p>
    <button v-if="selectedResource && !files.length && status === 'error'" type="button" class="nodrag nopan" @click="loadFiles(false)">Retry loading files</button>
    <button v-if="filePath && status !== 'ready' && status !== 'loading'" type="button" class="nodrag nopan" @click="selectFile()">{{ status === 'error' ? 'Retry download' : 'Download selected file' }}</button>
    <p v-if="status === 'loading'" role="status">Loading…</p>
    <p v-if="status === 'ready'" role="status">Ready: {{ data.fileName }} ({{ data.fileSize }} bytes)</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="!resources.length && data.locator?.path && !apiToken">Saved selection: {{ data.locator.resourceName }} / {{ data.locator.path }}. Enter a token to download it.</p>
  </div>
</template>
