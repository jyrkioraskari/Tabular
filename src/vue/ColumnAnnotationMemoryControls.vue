<script setup>
const props = defineProps({ id: String, language: String, rememberAnnotations: Boolean, storageError: String,
  annotationMemory: { type: Array, default: () => [] }, groupSettings: { type: Object, required: true },
  groupBusy: Boolean, groupError: String });
const emit = defineEmits(['change-group-settings', 'refresh-group-choices', 'share-saved-choices', 'remember-change']);
function generateCode() { emit('change-group-settings', { enabled: false, code: crypto.randomUUID() }); }
</script>

<template>
  <div class="column-description-node__browser-storage nodrag">
    <div class="column-description-node__group-memory">
      <strong class="column-description-node__memory-heading" tabindex="0"
        :title="language === 'de' ? 'Personen mit demselben Gruppencode können Auswahlen einschließlich Spaltenbeschreibungen teilen. Alle mit dem Code können sie sehen.' : 'People using this Tabular server can share choices with the same group code. Turning this on shares new selections, including their column descriptions. Anyone with the code can see them.'">{{ language === 'de' ? 'Merken' : 'Memory' }}</strong>
      <div class="column-description-node__memory-code-row">
        <label :for="`group-code-${id}`">{{ language === 'de' ? 'Gruppencode' : 'Group code' }}</label>
        <input :id="`group-code-${id}`" type="text" :value="groupSettings.code"
          :placeholder="language === 'de' ? 'Gruppencode eingeben oder erzeugen' : 'Enter or generate a group code'"
          @input="emit('change-group-settings', { enabled: false, code: $event.target.value.trim() })" />
        <button type="button" @click="generateCode">{{ language === 'de' ? 'Code erzeugen' : 'Generate code' }}</button>
      </div>
      <label class="column-description-node__memory-option"><input type="checkbox" :checked="groupSettings.enabled" :disabled="groupSettings.code.length < 12"
        @change="emit('change-group-settings', { ...groupSettings, enabled: $event.target.checked })" />
        {{ language === 'de' ? 'Gemeinsame Gruppenmerkliste verwenden' : 'Use shared group memory' }}</label>
      <div v-if="groupSettings.enabled" class="column-description-node__memory-actions">
        <button type="button" :disabled="groupBusy" @click="emit('refresh-group-choices')">{{ language === 'de' ? 'Gemeinsame Auswahlen aktualisieren' : 'Refresh shared choices' }}</button>
        <button type="button" :disabled="groupBusy || !rememberAnnotations || !annotationMemory.length" @click="emit('share-saved-choices')">{{ language === 'de' ? 'Meine gespeicherten Auswahlen teilen' : 'Share my saved choices' }}</button>
        <span v-if="groupBusy">{{ language === 'de' ? 'Gemeinsame Auswahlen werden geladen…' : 'Loading shared choices...' }}</span>
      </div>
      <p v-if="groupError" role="alert">{{ groupError }}</p>
    </div>
    <label class="column-description-node__remember column-description-node__memory-option"
      :title="language === 'de' ? 'Beim Deaktivieren werden die gespeicherte Kopie und alle gemerkten Auswahlen dieses Schritts aus dem Browser gelöscht.' : `Unchecking deletes this node's saved copy and all remembered choices from this browser.`">
      <input type="checkbox" :checked="rememberAnnotations" @change="emit('remember-change', $event)"
        :aria-description="language === 'de' ? 'Beim Deaktivieren werden die gespeicherte Kopie und alle gemerkten Auswahlen dieses Schritts aus dem Browser gelöscht.' : `Unchecking deletes this node's saved copy and all remembered choices from this browser.`" />
      {{ language === 'de' ? 'Spaltenannotationen in diesem Browser merken' : 'Remember column annotations in this browser' }}
    </label>
    <p v-if="storageError" role="alert">{{ storageError }}</p>
  </div>
</template>
