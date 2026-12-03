/**
 * Adapted from Coscine_Client src/coscineApi.js at
 * 1a2654b3a7b7340ec7009750a563140355348f15 (Apache-2.0).
 * Copyright and licence information: THIRD_PARTY_LICENSES.md.
 * This module keeps the client's resource, storage and download routes.
 */
const COSCINE_API_BASE = '/coscine-api';

function buildAuthorizationHeader(apiToken) {
  const trimmedToken = String(apiToken ?? '').trim();
  if (!trimmedToken) throw new Error('Enter a Coscine API token first.');
  return trimmedToken.toLowerCase().startsWith('bearer ')
    ? trimmedToken : `Bearer ${trimmedToken}`;
}

async function parseErrorResponse(response) {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const payload = await response.json().catch(() => null);
    const validationErrors = Object.values(payload?.errors ?? {}).flat()
      .map((value) => String(value).trim()).filter(Boolean);
    return payload?.title || payload?.message || payload?.detail ||
      validationErrors.join(' ') ||
      `Coscine request failed with HTTP ${response.status}.`;
  }
  const body = await response.text().catch(() => '');
  return body || `Coscine request failed with HTTP ${response.status}.`;
}

async function fetchCoscine(path, apiToken, options = {}) {
  const response = await fetch(`${COSCINE_API_BASE}${path}`, {
    ...options,
    headers: { Authorization: buildAuthorizationHeader(apiToken), ...options.headers },
  });
  if (!response.ok) throw new Error(await parseErrorResponse(response));
  return response;
}

async function fetchCoscineJson(path, apiToken, options = {}) {
  const response = await fetchCoscine(path, apiToken, {
    ...options,
    headers: { Accept: 'application/json', ...options.headers },
  });
  return response.status === 204 ? null : response.json();
}

export function encodeCoscinePath(path) {
  return String(path ?? '').replace(/^\/+/, '').split('/').filter(Boolean)
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

export async function fetchCoscineProjects(apiToken) {
  const payload = await fetchCoscineJson('/projects?PageNumber=1&PageSize=100&OrderBy=name%20asc', apiToken);
  return Array.isArray(payload?.data) ? payload.data : [];
}

export async function fetchCoscineResourcesForProject(apiToken, projectId) {
  const payload = await fetchCoscineJson(
    `/projects/${encodeURIComponent(projectId)}/resources?PageNumber=1&PageSize=100&OrderBy=name%20asc`, apiToken);
  return Array.isArray(payload?.data) ? payload.data : [];
}

function getCoscineResourceTypeName(resource) {
  const type = resource?.resourceType ?? resource?.type;
  return typeof type === 'string' ? type :
    (type?.displayName ?? type?.name ?? type?.label ?? type?.id ?? resource?.resourceTypeName ?? resource?.typeName ?? '');
}

export async function fetchCoscineResourceOptions(apiToken) {
  const projects = await fetchCoscineProjects(apiToken);
  const groups = await Promise.all(projects.map(async (project) => {
    const resources = await fetchCoscineResourcesForProject(apiToken, project.id);
    return resources.map((resource) => ({
      projectId: project.id,
      projectName: project.displayName || project.name || project.slug || project.id,
      resourceId: resource.id,
      resourceName: resource.displayName || resource.name || resource.id,
      resourceType: getCoscineResourceTypeName(resource),
    }));
  }));
  return { projects: projects.length, resources: groups.flat() };
}

function normalizeCoscineCollection(payload) {
  for (const collection of [payload, payload?.data, payload?.items, payload?.children, payload?.entries]) {
    if (Array.isArray(collection)) return collection;
  }
  return [];
}

function getCoscineEntryPath(entry) {
  return String(entry?.path ?? entry?.name ?? entry?.fileName ?? entry?.key ?? entry?.id ?? '').replace(/^\/+/, '');
}
function isDirectoryPath(path) { return String(path ?? '').endsWith('/'); }
function isInternalCoscinePath(path) {
  const normalizedPath = String(path ?? '').replace(/^\/+/, '');
  return normalizedPath === '.coscine' || normalizedPath.startsWith('.coscine/');
}
function isCoscineDirectoryEntry(entry) {
  const type = String(entry?.type ?? entry?.kind ?? entry?.resourceType ?? '').toLowerCase();
  const path = getCoscineEntryPath(entry);
  return Boolean(isDirectoryPath(path) || entry?.isFolder || entry?.isDirectory ||
    entry?.hasChildren || type === 'tree' || type.includes('folder') || type.includes('directory'));
}
function isCoscineFileEntry(entry) {
  const path = getCoscineEntryPath(entry);
  return Boolean(path && !isInternalCoscinePath(path) && !isCoscineDirectoryEntry(entry));
}

async function fetchCoscineStorageEntries(apiToken, projectId, resourceId, path) {
  const base = `/projects/${encodeURIComponent(projectId)}/resources/${encodeURIComponent(resourceId)}/storage`;
  const encodedPath = encodeCoscinePath(path);
  const candidates = encodedPath
    ? [`${base}/${encodedPath}`, `${base}?Path=${encodeURIComponent(path)}`]
    : [base, `${base}?Path=/`];
  for (const candidate of candidates) {
    try { return normalizeCoscineCollection(await fetchCoscineJson(candidate, apiToken)); }
    catch { /* The client tries the alternate storage route for this resource type. */ }
  }
  return [];
}

export async function fetchCoscineResourceDetails(apiToken, { projectId, resourceId }) {
  if (!projectId || !resourceId) throw new Error('Project ID and resource ID are required.');
  const rootEntries = await fetchCoscineStorageEntries(apiToken, projectId, resourceId, '');
  const files = rootEntries.filter(isCoscineFileEntry).map((entry) => ({ ...entry, path: getCoscineEntryPath(entry) }));
  const folders = rootEntries.filter(isCoscineDirectoryEntry);
  const seenFolders = new Set();
  while (folders.length) {
    const folder = folders.shift();
    const path = getCoscineEntryPath(folder);
    if (!path || isInternalCoscinePath(path) || seenFolders.has(path)) continue;
    seenFolders.add(path);
    const children = await fetchCoscineStorageEntries(apiToken, projectId, resourceId, path).catch(() => []);
    folders.push(...children.filter(isCoscineDirectoryEntry));
    files.push(...children.filter(isCoscineFileEntry).map((entry) => ({ ...entry, path: getCoscineEntryPath(entry) })));
  }
  return { files: Array.from(new Map(files.map((file) => [file.path, file])).values()), loadedAt: new Date().toISOString() };
}

export async function downloadCoscineFile(apiToken, { projectId, resourceId, path, signal }) {
  if (!projectId || !resourceId || !path) throw new Error('Project ID, resource ID, and file path are required.');
  if (isInternalCoscinePath(path) || isDirectoryPath(path)) throw new Error('Select a file to download.');
  return fetchCoscine(
    `/projects/${encodeURIComponent(projectId)}/resources/${encodeURIComponent(resourceId)}/storage/${encodeCoscinePath(path)}/content`,
    apiToken, { signal });
}

export const coscineDownloadService = {
  fetchResourceOptions: fetchCoscineResourceOptions,
  fetchResourceDetails: fetchCoscineResourceDetails,
  downloadFile: downloadCoscineFile,
};
