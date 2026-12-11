<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import CodeMirror from '@uiw/vue-codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { oneDark } from '@codemirror/theme-one-dark'

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
type DescriptionEntry = { path: string; value: string; update: (value: string) => void }

const data = ref<JsonValue | null>(null)
const fileName = ref('data.json')
const error = ref('')
const notice = ref('')
const activePath = ref('')
const darkEditor = ref(false)
const extensions = [markdown()]

function isRecord(value: JsonValue): value is { [key: string]: JsonValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function findDescriptions(root: JsonValue): DescriptionEntry[] {
  const found: DescriptionEntry[] = []
  function visit(value: JsonValue, path: string[]) {
    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, [...path, String(index)]))
      return
    }
    if (!isRecord(value)) return
    for (const [key, child] of Object.entries(value)) {
      const currentPath = [...path, key]
      if (key === 'description' && typeof child === 'string') {
        found.push({
          path: currentPath.join('.'),
          value: child,
          update: (next) => setAtPath(root, currentPath, next),
        })
      } else {
        visit(child, currentPath)
      }
    }
  }
  visit(root, [])
  return found
}

function setAtPath(root: JsonValue, path: string[], value: string) {
  let current: JsonValue = root
  for (const part of path.slice(0, -1)) {
    if (Array.isArray(current)) current = current[Number(part)]
    else if (isRecord(current)) current = current[part]
    else return
  }
  const last = path[path.length - 1]
  if (Array.isArray(current)) current[Number(last)] = value
  else if (isRecord(current)) current[last] = value
}

const descriptions = computed(() => data.value === null ? [] : findDescriptions(data.value))
const selected = computed(() => descriptions.value.find(item => item.path === activePath.value) ?? descriptions.value[0])
const jsonPreview = computed(() => data.value === null ? '' : JSON.stringify(data.value, null, 2))

async function loadFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  notice.value = ''
  try {
    const text = await file.text()
    const parsed: unknown = JSON.parse(text)
    if (parsed === undefined) throw new Error('Il file non contiene un valore JSON valido.')
    data.value = parsed as JsonValue
    fileName.value = file.name
    activePath.value = ''
    notice.value = `File caricato: ${file.name}`
  } catch (err) {
    data.value = null
    error.value = err instanceof Error ? err.message : 'Impossibile leggere il file.'
  } finally {
    input.value = ''
  }
}

function validateAndDownload() {
  error.value = ''
  notice.value = ''
  if (data.value === null) {
    error.value = 'Carica prima un file JSON.'
    return
  }
  try {
    const serialized = JSON.stringify(data.value, null, 2)
    if (typeof serialized !== 'string') throw new Error('Il contenuto non può essere serializzato.')
    JSON.parse(serialized)
    const blob = new Blob([serialized + '\n'], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName.value.replace(/\.json$/i, '') + '-edited.json'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    notice.value = 'JSON valido: download avviato.'
  } catch (err) {
    error.value = err instanceof Error ? `Validazione non superata: ${err.message}` : 'Errore durante la validazione.'
  }
}

function resetFile() {
  data.value = null
  fileName.value = 'data.json'
  activePath.value = ''
  error.value = ''
  notice.value = ''
}
onBeforeUnmount(() => { /* object URLs are revoked immediately after download */ })
</script>

<template>
  <main class="app-shell">
    <header class="topbar">
      <a class="brand" href="#" @click.prevent="resetFile">
        <span class="brand-mark">{ }</span>
        <span>JSON<span class="brand-light">Description</span></span>
      </a>
      <span class="topbar-note">LOCAL JSON WORKSPACE</span>
    </header>

    <section class="intro">
      <div class="eyebrow"><span class="eyebrow-dot"></span> DEVELOPER TOOL</div>
      <h1>Le tue descrizioni,<br /><span>in un unico posto.</span></h1>
      <p>Importa un JSON, modifica ogni campo <code>description</code> con Markdown e scarica il risultato dopo la validazione.</p>
    </section>

    <section class="workspace">
      <div class="toolbar">
        <div class="file-status">
          <span class="status-icon">▤</span>
          <div>
            <strong>{{ data ? fileName : 'Nessun file caricato' }}</strong>
            <small>{{ data ? `${descriptions.length} descrizioni trovate` : 'Seleziona un file JSON per iniziare' }}</small>
          </div>
        </div>
        <div class="toolbar-actions">
          <label class="button button-secondary upload-button">
            <span>＋</span> Importa JSON
            <input type="file" accept=".json,application/json" @change="loadFile" />
          </label>
          <button class="button button-primary" :disabled="!data" @click="validateAndDownload">
            <span>↓</span> Valida e scarica
          </button>
        </div>
      </div>

      <div v-if="error" class="message message-error"><strong>Attenzione</strong> {{ error }}</div>
      <div v-if="notice" class="message message-success"><strong>✓</strong> {{ notice }}</div>

      <div v-if="!data" class="empty-state">
        <div class="empty-icon">↥</div>
        <h2>Inizia importando un file</h2>
        <p>Trascina mentalmente qui il tuo flusso di lavoro: seleziona un file .json dal computer per visualizzare tutte le descrizioni modificabili.</p>
        <label class="button button-primary empty-upload">Scegli file JSON<input type="file" accept=".json,application/json" @change="loadFile" /></label>
        <span class="privacy-note"><span>◈</span> Il file resta nel tuo browser. Nessun upload al server.</span>
      </div>

      <div v-else class="editor-layout">
        <aside class="sidebar">
          <div class="sidebar-heading">
            <div><span class="section-kicker">CONTENUTO</span><h3>Descrizioni</h3></div>
            <span class="count">{{ descriptions.length }}</span>
          </div>
          <div v-if="descriptions.length" class="description-list">
            <button
              v-for="(item, index) in descriptions"
              :key="item.path"
              class="description-item"
              :class="{ active: selected?.path === item.path }"
              @click="activePath = item.path"
            >
              <span class="item-number">{{ String(index + 1).padStart(2, '0') }}</span>
              <span class="item-copy"><strong>{{ item.path.split('.').slice(-2).join(' / ') }}</strong><small>{{ item.path }}</small></span>
              <span class="item-arrow">›</span>
            </button>
          </div>
          <div v-else class="no-descriptions">Non sono stati trovati campi <code>description</code> di tipo stringa.</div>
          <button class="reset-button" @click="resetFile">← Rimuovi file</button>
        </aside>

        <section class="editor-panel">
          <template v-if="selected">
            <div class="panel-heading">
              <div><span class="section-kicker">MARKDOWN EDITOR</span><h2>{{ selected.path }}</h2></div>
              <span class="edit-badge"><span></span> Modificabile</span>
            </div>
            <div class="editor-toolbar"><span>✎ &nbsp; Markdown</span><button @click="darkEditor = !darkEditor">{{ darkEditor ? 'Tema chiaro' : 'Tema scuro' }}</button></div>
            <CodeMirror
              :model-value="selected.value"
              :extensions="extensions"
              :theme="darkEditor ? oneDark : undefined"
              :basic-setup="{ lineNumbers: true, foldGutter: true, highlightActiveLine: true }"
              class="markdown-editor"
              @update:model-value="selected.update"
            />
            <div class="editor-footer"><span>Markdown supportato</span><span>{{ selected.value.length }} caratteri</span></div>
            <div class="preview">
              <div class="preview-heading"><span class="section-kicker">ANTEPRIMA SORGENTE</span><span>Testo Markdown</span></div>
              <pre>{{ selected.value || 'La descrizione è vuota.' }}</pre>
            </div>
          </template>
          <div v-else class="no-descriptions main-empty">Nessun campo description da modificare in questo file.</div>
        </section>
      </div>
    </section>

    <section v-if="data" class="json-details">
      <div><span class="section-kicker">CONTROLLO DATI</span><h3>JSON completo</h3></div>
      <details><summary>Visualizza anteprima del JSON aggiornato</summary><pre>{{ jsonPreview }}</pre></details>
    </section>

    <footer><span>JSON DESCRIPTION MANAGER</span><span>Client-side · Vue 3</span></footer>
  </main>
</template>

<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap');
:root{font-family:'DM Sans',sans-serif;color:#20251f;background:#f6f7f4;font-synthesis:none;text-rendering:optimizeLegibility}
*{box-sizing:border-box}body{margin:0;min-width:320px}.app-shell{max-width:1160px;margin:0 auto;padding:0 36px}.topbar{height:76px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e6e9e2}.brand{display:flex;align-items:center;gap:11px;text-decoration:none;color:#20251f;font:700 17px 'Space Grotesk',sans-serif;letter-spacing:-.7px}.brand-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:#d9f36a;color:#303b18;font:600 14px 'DM Mono',monospace}.brand-light{font-weight:400;color:#778071}.topbar-note,.section-kicker,.eyebrow,footer{font:500 10px 'DM Mono',monospace;letter-spacing:1.2px;color:#818a7b}.intro{padding:60px 0 34px}.eyebrow{display:flex;align-items:center;gap:9px;color:#687b42}.eyebrow-dot{width:7px;height:7px;border-radius:50%;background:#a4cc35}.intro h1{font:600 clamp(38px,5vw,58px)/1.06 'Space Grotesk',sans-serif;letter-spacing:-2.7px;margin:18px 0 14px}.intro h1 span{color:#8a9680}.intro p{max-width:600px;color:#72796e;line-height:1.7;margin:0;font-size:14px}.intro code,.no-descriptions code{background:#edf1e8;padding:3px 6px;border-radius:5px;color:#52662e;font:12px 'DM Mono',monospace}.workspace{background:white;border:1px solid #e7eae3;border-radius:15px;box-shadow:0 12px 40px #34421a0a;overflow:hidden}.toolbar{min-height:77px;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #edf0ea;gap:16px}.file-status{display:flex;align-items:center;gap:12px}.status-icon{width:36px;height:36px;border-radius:9px;background:#f0f3eb;display:grid;place-items:center;color:#71834b;font-size:18px}.file-status strong,.file-status small{display:block}.file-status strong{font-size:12px}.file-status small{font-size:11px;color:#92988c;margin-top:3px}.toolbar-actions{display:flex;gap:9px}.button{border:0;border-radius:8px;padding:10px 14px;font:600 12px 'DM Sans',sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px;white-space:nowrap}.button-primary{background:#28351f;color:white}.button-primary:hover{background:#3d512d}.button-primary:disabled{opacity:.4;cursor:not-allowed}.button-secondary{background:#f1f3ee;color:#384333}.upload-button input,.empty-upload input{display:none}.message{margin:14px 20px 0;padding:11px 14px;border-radius:8px;font-size:12px}.message-error{background:#fff0ed;color:#9e3e2d}.message-success{background:#eff7df;color:#526b28}.empty-state{text-align:center;padding:65px 24px 70px;max-width:510px;margin:auto}.empty-icon{margin:0 auto 20px;width:54px;height:54px;border:1px dashed #c8d1bc;border-radius:15px;display:grid;place-items:center;font-size:26px;color:#83965f;background:#f8faf5}.empty-state h2{font:600 21px 'Space Grotesk',sans-serif;margin:0 0 9px;letter-spacing:-.5px}.empty-state p{font-size:13px;line-height:1.7;color:#858b80;margin:0 auto 22px}.empty-upload{display:inline-flex}.privacy-note{display:flex;justify-content:center;align-items:center;gap:7px;margin-top:18px;font-size:10px;color:#949b8e}.privacy-note span{color:#7d9650}.editor-layout{display:grid;grid-template-columns:285px minmax(0,1fr);min-height:540px}.sidebar{border-right:1px solid #edf0ea;padding:21px 14px 14px;display:flex;flex-direction:column}.sidebar-heading{display:flex;justify-content:space-between;align-items:center;padding:0 8px 17px}.sidebar-heading h3,.json-details h3{font:600 17px 'Space Grotesk',sans-serif;margin:5px 0 0}.count{font:11px 'DM Mono',monospace;background:#eff3e8;padding:5px 8px;border-radius:6px;color:#657b3e}.description-list{display:flex;flex-direction:column;gap:4px}.description-item{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:11px 8px;border:1px solid transparent;background:transparent;border-radius:8px;cursor:pointer;color:#333b30}.description-item:hover{background:#f7f8f5}.description-item.active{background:#f2f6e9;border-color:#e6edda}.item-number{font:10px 'DM Mono',monospace;color:#98a18e}.item-copy{min-width:0;flex:1}.item-copy strong,.item-copy small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.item-copy strong{font-size:11px;font-weight:600}.item-copy small{font:9px 'DM Mono',monospace;color:#969d91;margin-top:4px}.item-arrow{font-size:17px;color:#a6af9b}.reset-button{margin-top:auto;border:0;border-top:1px solid #edf0ea;background:transparent;text-align:left;padding:17px 8px 3px;color:#828a7b;font-size:11px;cursor:pointer}.editor-panel{padding:22px 24px 24px;min-width:0}.panel-heading{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-bottom:20px}.panel-heading h2{font:500 13px 'DM Mono',monospace;margin:7px 0 0;overflow-wrap:anywhere;color:#444d3f}.edit-badge{font-size:10px;color:#73834e;white-space:nowrap}.edit-badge span{display:inline-block;width:6px;height:6px;background:#9cbe4c;border-radius:50%;margin-right:5px}.editor-toolbar{height:35px;background:#f5f6f3;border:1px solid #e8ebe4;border-bottom:0;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;padding:0 11px;font:10px 'DM Mono',monospace;color:#707a68}.editor-toolbar button{border:0;background:transparent;color:#73834e;font-size:10px;cursor:pointer}.markdown-editor{border:1px solid #e8ebe4;border-radius:0 0 8px 8px;overflow:hidden}.markdown-editor .cm-editor{font:12px/1.7 'DM Mono',monospace;min-height:190px}.markdown-editor .cm-scroller{min-height:190px}.editor-footer{display:flex;justify-content:space-between;margin-top:8px;color:#9ba194;font:9px 'DM Mono',monospace}.preview{margin-top:24px;border:1px solid #edf0ea;border-radius:8px;overflow:hidden}.preview-heading{display:flex;justify-content:space-between;padding:11px 13px;background:#fafbf9;border-bottom:1px solid #edf0ea}.preview-heading>span:last-child{font-size:10px;color:#a0a597}.preview pre,.json-details pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;margin:0;color:#626c5b;font:11px/1.7 'DM Mono',monospace;max-height:180px;overflow:auto}.no-descriptions{padding:20px;color:#8a9185;font-size:12px;line-height:1.6}.main-empty{display:grid;place-items:center;min-height:300px;text-align:center}.json-details{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;padding:23px 4px 28px}.json-details h3{font-size:15px}.json-details details{max-width:650px;flex:1;font-size:11px;color:#697361}.json-details summary{cursor:pointer;text-align:right;padding:8px 0}.json-details pre{background:#fff;border:1px solid #e7eae3;border-radius:8px;max-height:260px}footer{border-top:1px solid #e6e9e2;padding:19px 0 26px;display:flex;justify-content:space-between;font-size:9px}
@media(max-width:720px){.app-shell{padding:0 17px}.intro{padding:43px 0 27px}.intro h1{letter-spacing:-1.8px}.topbar-note{font-size:8px}.toolbar{align-items:flex-start;flex-direction:column}.toolbar-actions{width:100%}.toolbar-actions>*{flex:1;justify-content:center}.editor-layout{grid-template-columns:1fr}.sidebar{border-right:0;border-bottom:1px solid #edf0ea;max-height:230px}.description-list{overflow:auto}.reset-button{margin-top:12px}.editor-panel{padding:20px 14px}.json-details{flex-direction:column}.json-details details{width:100%;max-width:none}.json-details summary{text-align:left}}
</style>
