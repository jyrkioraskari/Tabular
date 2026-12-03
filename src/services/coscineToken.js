import { ref, watch } from 'vue';

const storageKey = 'tabular-rdm.coscine-api-token.v1';

function readStoredToken() {
  try { return window.localStorage.getItem(storageKey) || ''; } catch { return ''; }
}

// Shared by both Coscine nodes. Credentials remain outside workflow node data.
export const coscineApiToken = ref(readStoredToken());
export const rememberCoscineToken = ref(Boolean(coscineApiToken.value));
export const coscineTokenStorageError = ref('');

watch(coscineApiToken, (token) => {
  if (!rememberCoscineToken.value) return;
  try {
    if (token) window.localStorage.setItem(storageKey, token);
    else window.localStorage.removeItem(storageKey);
    coscineTokenStorageError.value = '';
  } catch {
    coscineTokenStorageError.value = 'save';
  }
}, { flush: 'sync' });

export function setRememberCoscineToken(remember) {
  try {
    if (remember && coscineApiToken.value) window.localStorage.setItem(storageKey, coscineApiToken.value);
    else window.localStorage.removeItem(storageKey);
    rememberCoscineToken.value = remember;
    coscineTokenStorageError.value = '';
    return true;
  } catch {
    coscineTokenStorageError.value = remember ? 'save' : 'remove';
    return false;
  }
}
