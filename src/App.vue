<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, triggerRef, watch } from 'vue'
import { EditorView } from '@codemirror/view'
import { Codemirror as CodeMirror } from 'vue-codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { oneDark } from '@codemirror/theme-one-dark'
import DescriptionTreeNode from './DescriptionTreeNode.vue'
import type { DescriptionTreeItem } from './DescriptionTreeNode.vue'

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }
type DescriptionEntry = {
  id: string
  path: string
  value: string
  update: (value: string) => void
}

const data = shallowRef<JsonValue>(null)
const hasLoaded = ref(false)
const fileName = ref('Nessun file selezionato')
const error = ref('')
const notice = ref('')
const activeId = ref('')
type ThemeMode = 'dark' | 'light'
const theme = ref<ThemeMode>('dark')
const sidebarWidth = ref(292)
const localSaveStatus = ref<'ready' | 'saving' | 'saved' | 'error'>('ready')
const editorView = shallowRef<EditorView | null>(null)
const extensions = computed(() => [
  markdown(),
  EditorView.lineWrapping,
  ...(theme.value === 'dark' ? [oneDark] : []),
])

declare global {
  interface Window {
    acquireVsCodeApi?: () => { postMessage: (message: unknown) => void }
  }
}

const vscode = typeof window.acquireVsCodeApi === 'function' ? window.acquireVsCodeApi() : null
const isVsCode = vscode !== null
let saveTimer: number | undefined
let noticeTimer: number | undefined
let resizeStart: { x: number; width: number } | null = null
let applyingHostDocument = false

function sendDocumentToHost() {
  if (!vscode || !hasLoaded.value) return
  const serialized = JSON.stringify(data.value, null, 2)
  if (typeof serialized === 'string') vscode.postMessage({ type: 'edit', text: serialized + '\n' })
}

async function handleHostMessage(event: MessageEvent) {
  const message = event.data as { type?: string; text?: string; fileName?: string }
  if (message.type !== 'document' || typeof message.text !== 'string') return
  try {
    const parsed: unknown = JSON.parse(message.text)
    const sameData = hasLoaded.value && JSON.stringify(data.value) === JSON.stringify(parsed)
    if (!sameData) {
      applyingHostDocument = true
      data.value = parsed as JsonValue
      hasLoaded.value = true
      activeId.value = ''
      editorView.value = null
      await nextTick()
      applyingHostDocument = false
    }
    fileName.value = message.fileName ?? 'JSON'
    error.value = ''
  } catch (err) {
    applyingHostDocument = false
    error.value = err instanceof Error ? err.message : 'Il documento JSON non è valido.'
  }
}

function restoreWorkspace() {
  if (isVsCode) return
  try {
    const raw = window.localStorage.getItem('jsonDescriptionManager.workspace.v2')
    if (!raw) return
    const saved = JSON.parse(raw) as Record<string, unknown>
    if (saved.version !== 2) return
    if (saved.theme === 'dark' || saved.theme === 'light') theme.value = saved.theme
    if (typeof saved.sidebarWidth === 'number' && Number.isFinite(saved.sidebarWidth)) {
      sidebarWidth.value = Math.max(220, Math.min(560, saved.sidebarWidth))
    }
    if (typeof saved.hasLoaded === 'boolean') {
      hasLoaded.value = saved.hasLoaded
      data.value = saved.hasLoaded ? (saved.data as JsonValue ?? null) : null
    }
    if (typeof saved.fileName === 'string') fileName.value = saved.fileName
    if (typeof saved.activeId === 'string') activeId.value = saved.activeId
    localSaveStatus.value = 'saved'
  } catch {
    localSaveStatus.value = 'error'
  }
}

function persistWorkspace() {
  if (isVsCode) return
  try {
    window.localStorage.setItem('jsonDescriptionManager.workspace.v2', JSON.stringify({
      version: 2,
      hasLoaded: hasLoaded.value,
      data: hasLoaded.value ? data.value : null,
      fileName: fileName.value,
      activeId: activeId.value,
      theme: theme.value,
      sidebarWidth: sidebarWidth.value,
    }))
    localSaveStatus.value = 'saved'
  } catch {
    localSaveStatus.value = 'error'
  }
}

function scheduleWorkspaceSave() {
  if (isVsCode) return
  localSaveStatus.value = 'saving'
  if (saveTimer !== undefined) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(persistWorkspace, 350)
}

function showNotice(message: string, duration = 2800) {
  if (noticeTimer !== undefined) window.clearTimeout(noticeTimer)
  notice.value = message
  noticeTimer = window.setTimeout(() => {
    notice.value = ''
    noticeTimer = undefined
  }, duration)
}

restoreWorkspace()
document.documentElement.dataset.theme = theme.value

watch(theme, (value) => {
  document.documentElement.dataset.theme = value
})

watch(
  [data, hasLoaded],
  () => {
    if (isVsCode) {
      if (!applyingHostDocument) sendDocumentToHost()
    } else {
      scheduleWorkspaceSave()
    }
  },
  { deep: true, flush: 'post' },
)

watch([fileName, activeId, theme, sidebarWidth], scheduleWorkspaceSave, { flush: 'post' })

if (isVsCode) {
  window.addEventListener('message', handleHostMessage)
  vscode?.postMessage({ type: 'ready' })
} else {
  window.addEventListener('beforeunload', persistWorkspace)
}

onBeforeUnmount(() => {
  if (saveTimer !== undefined) window.clearTimeout(saveTimer)
  if (noticeTimer !== undefined) window.clearTimeout(noticeTimer)
  persistWorkspace()
  window.removeEventListener('beforeunload', persistWorkspace)
  window.removeEventListener('message', handleHostMessage)
})

function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
}

function startSidebarResize(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  resizeStart = { x: event.clientX, width: sidebarWidth.value }
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function moveSidebarResize(event: PointerEvent) {
  if (!resizeStart) return
  const maxWidth = Math.min(560, Math.floor(window.innerWidth * 0.5))
  sidebarWidth.value = Math.max(
    220,
    Math.min(maxWidth, resizeStart.width + event.clientX - resizeStart.x),
  )
}

function stopSidebarResize(event: PointerEvent) {
  resizeStart = null
  const target = event.currentTarget as HTMLElement
  if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
}

function handleSidebarResizeKey(event: KeyboardEvent) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
  event.preventDefault()
  const delta = event.key === 'ArrowRight' ? 12 : -12
  const maxWidth = Math.min(560, Math.floor(window.innerWidth * 0.5))
  sidebarWidth.value = Math.max(220, Math.min(maxWidth, sidebarWidth.value + delta))
}

function resetSidebarWidth() {
  sidebarWidth.value = 292
}

function isRecord(value: JsonValue): value is { [key: string]: JsonValue } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function formatPath(parts: string[]): string {
  return parts.reduce((path, part) => /^\d+$/.test(part) ? `${path}[${part}]` : `${path}.${part}`, '$')
}

function setAtPath(root: JsonValue, path: string[], value: string) {
  let current: JsonValue = root
  for (const part of path.slice(0, -1)) {
    let next: JsonValue | undefined
    if (Array.isArray(current)) next = current[Number(part)]
    else if (isRecord(current)) next = current[part]
    else return
    if (next === undefined) return
    current = next
  }
  const last = path[path.length - 1]
  if (last === undefined) return
  if (Array.isArray(current)) current[Number(last)] = value
  else if (isRecord(current)) current[last] = value
  triggerRef(data)
}

function buildDescriptionTree(root: JsonValue): { nodes: DescriptionTreeItem[]; entries: DescriptionEntry[] } {
  const entries: DescriptionEntry[] = []

  function countDescriptions(nodes: DescriptionTreeItem[]): number {
    return nodes.reduce((total, node) => total + (node.kind === 'description' ? 1 : node.count ?? 0), 0)
  }

  function createNode(value: JsonValue, path: string[], label: string): DescriptionTreeItem | null {
    if (Array.isArray(value)) {
      const children = value
        .map((child, index) => createNode(child, [...path, String(index)], `[${index}]`))
        .filter((node): node is DescriptionTreeItem => node !== null)
      return children.length
        ? { id: JSON.stringify(path), label, kind: 'branch', count: countDescriptions(children), children }
        : null
    }
    if (!isRecord(value)) return null

    const children: DescriptionTreeItem[] = []
    for (const [key, child] of Object.entries(value)) {
      const childPath = [...path, key]
      if (key === 'description' && typeof child === 'string') {
        const entry: DescriptionEntry = {
          id: JSON.stringify(childPath),
          path: formatPath(childPath),
          value: child,
          update: (next) => setAtPath(root, childPath, next),
        }
        entries.push(entry)
        children.push({ id: entry.id, label: 'description', kind: 'description', path: entry.path })
      } else {
        const childNode = createNode(child, childPath, key)
        if (childNode) children.push(childNode)
      }
    }

    return children.length
      ? { id: JSON.stringify(path), label, kind: 'branch', count: countDescriptions(children), children }
      : null
  }

  const rootNode = createNode(root, [], 'root')
  return { nodes: rootNode?.children ?? [], entries }
}

const treeState = computed(() => hasLoaded.value
  ? buildDescriptionTree(data.value)
  : { nodes: [], entries: [] })
const descriptionTree = computed(() => treeState.value.nodes)
const descriptions = computed(() => treeState.value.entries)
const selected = computed(() => descriptions.value.find((item) => item.id === activeId.value) ?? descriptions.value[0])
const selectedIndex = computed(() => selected.value ? descriptions.value.findIndex((item) => item.id === selected.value?.id) + 1 : 0)

async function loadFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  error.value = ''
  notice.value = ''
  try {
    const parsed: unknown = JSON.parse(await file.text())
    data.value = parsed as JsonValue
    hasLoaded.value = true
    fileName.value = file.name
    activeId.value = ''
    editorView.value = null
    showNotice(`File caricato: ${file.name}`)
  } catch (err) {
    hasLoaded.value = false
    data.value = null
    error.value = err instanceof Error ? err.message : 'Impossibile leggere il file.'
  } finally {
    input.value = ''
  }
}

function validateAndDownload() {
  if (isVsCode) {
    sendDocumentToHost()
    showNotice('JSON valido: usa Salva di VS Code per salvare il file.')
    return
  }
  error.value = ''
  notice.value = ''
  if (!hasLoaded.value) return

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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    showNotice('JSON valido: download avviato.')
  } catch (err) {
    error.value = err instanceof Error ? `Validazione non superata: ${err.message}` : 'Errore durante la validazione.'
  }
}

function handleEditorReady(payload: { view: EditorView }) {
  editorView.value = payload.view
}

function applyWrap(before: string, after = before, placeholder = 'testo') {
  const view = editorView.value
  if (!view) return
  const range = view.state.selection.main
  const selectedText = view.state.doc.sliceString(range.from, range.to)
  const content = selectedText || placeholder
  const selectionStart = range.from + before.length

  view.dispatch({
    changes: { from: range.from, to: range.to, insert: `${before}${content}${after}` },
    selection: { anchor: selectionStart, head: selectionStart + content.length },
  })
  view.focus()
}

function applyLinePrefix(prefix: string, mode: 'heading' | 'bullet' | 'number' | 'quote') {
  const view = editorView.value
  if (!view) return
  const cursor = view.state.selection.main.head
  const line = view.state.doc.lineAt(cursor)
  const patterns: Record<typeof mode, RegExp> = {
    heading: /^#{1,6}\s/,
    bullet: /^[-*+]\s/,
    number: /^\d+\.\s/,
    quote: /^>\s/,
  }
  const existing = line.text.match(patterns[mode])?.[0] ?? ''
  const insert = existing === prefix ? '' : prefix
  view.dispatch({
    changes: { from: line.from, to: line.from + existing.length, insert },
    selection: { anchor: cursor + insert.length - existing.length },
  })
  view.focus()
}

function insertHorizontalRule() {
  const view = editorView.value
  if (!view) return
  const cursor = view.state.selection.main.head
  const insert = '\n\n---\n\n'
  view.dispatch({ changes: { from: cursor, insert }, selection: { anchor: cursor + insert.length } })
  view.focus()
}

function insertCodeBlock() {
  const fence = String.fromCharCode(96, 96, 96)
  applyWrap(fence + '\n', '\n' + fence, 'codice')
}

function insertLink() {
  applyWrap('[', '](https://)', 'testo del link')
}

function handleEditorChange(value: string) {
  selected.value?.update(value)
}

function resetFile() {
  data.value = null
  hasLoaded.value = false
  fileName.value = 'Nessun file selezionato'
  activeId.value = ''
  editorView.value = null
  error.value = ''
  notice.value = ''
}
</script>

<template>
  <main class="app-shell" :class="{ 'theme-dark': theme === 'dark' }">
    <header class="topbar">
      <div class="brand-lockup">
        <span class="brand-accent"></span>
        <div>
          <div class="brand-name">JSON DESCRIPTION MANAGER</div>
          <div class="brand-caption">LODESTAR · CONTENT WORKSPACE</div>
        </div>
      </div>
      <div class="topbar-meta">
        <span v-if="!isVsCode" class="storage-status" :class="{ 'storage-error': localSaveStatus === 'error' }">
          <span class="storage-dot"></span>
          {{ localSaveStatus === 'error' ? 'Memoria locale non disponibile' : localSaveStatus === 'saving' ? 'Salvataggio...' : 'Salvato in locale' }}
        </span>
        <span class="topbar-note">{{ isVsCode ? 'VS CODE EDITOR' : 'LOCAL TOOL' }}</span>
      </div>
    </header>

    <section class="page-heading">
      <div>
        <span class="eyebrow">CONTENT WORKSPACE</span>
        <h1>Description Studio</h1>
        <p>Esplora la struttura del JSON e lavora sulle descrizioni con gli strumenti Markdown.</p>
      </div>
      <div class="page-actions">
        <div class="file-meta">
          <span class="file-meta-label">FILE ATTIVO</span>
          <strong :title="fileName">{{ fileName }}</strong>
        </div>
        <label v-if="!isVsCode" class="button button-secondary">
          Importa JSON
          <input type="file" accept=".json,application/json" @change="loadFile" />
        </label>
        <button class="button button-theme" type="button" :aria-pressed="theme === 'dark'" @click="toggleTheme">
          {{ theme === 'dark' ? 'Tema chiaro' : 'Tema scuro' }}
        </button>
        <button v-if="!isVsCode" class="button button-primary" :disabled="!hasLoaded" @click="validateAndDownload">
          <span aria-hidden="true">↓</span> Valida e scarica
        </button>
      </div>
    </section>

    <div v-if="error" class="message message-error"><strong>Errore di lettura</strong> {{ error }}</div>
    <div v-if="notice" class="message message-success"><strong>✓</strong> {{ notice }}</div>

    <section v-if="!hasLoaded" class="empty-state">
      <div class="empty-symbol">{ }</div>
      <span class="eyebrow">PRONTO PER INIZIARE</span>
      <h2>Carica un file JSON</h2>
      <p>Il contenuto viene elaborato interamente nel browser. Individuerò automaticamente tutti i campi <code>description</code> testuali, anche negli oggetti e negli array annidati.</p>
      <label v-if="!isVsCode" class="button button-primary empty-upload">Seleziona file JSON<input type="file" accept=".json,application/json" @change="loadFile" /></label>
      <span class="privacy-note">{{ isVsCode ? 'Apri un file JSON con JSON Description Manager.' : 'Il file non viene caricato su alcun server.' }}</span>
    </section>

    <section v-else class="workspace-grid" :style="{ '--sidebar-width': sidebarWidth + 'px' }">
      <aside class="tree-panel">
        <div class="tree-panel-heading">
          <div>
            <span class="eyebrow">NAVIGAZIONE</span>
            <h2>Struttura JSON</h2>
          </div>
          <span class="tree-total">{{ descriptions.length }}</span>
        </div>
        <p class="tree-help">Apri gli oggetti per seguire i livelli del documento e seleziona una description da modificare.</p>
        <div v-if="descriptionTree.length" class="tree-scroll">
          <DescriptionTreeNode
            v-for="node in descriptionTree"
            :key="node.id"
            :node="node"
            :selected-id="selected?.id ?? ''"
            @select="activeId = $event"
          />
        </div>
        <div v-else class="tree-empty">
          Nessun campo <code>description</code> testuale trovato nel file.
        </div>
        <button v-if="!isVsCode" class="reset-button" @click="resetFile">Rimuovi file</button>
      </aside>

      <div
        class="resize-handle"
        role="separator"
        aria-label="Ridimensiona il pannello di navigazione"
        aria-orientation="vertical"
        :aria-valuenow="sidebarWidth"
        aria-valuemin="220"
        aria-valuemax="560"
        tabindex="0"
        @pointerdown="startSidebarResize"
        @pointermove="moveSidebarResize"
        @pointerup="stopSidebarResize"
        @pointercancel="stopSidebarResize"
        @keydown="handleSidebarResizeKey"
        @dblclick="resetSidebarWidth"
      >
        <span></span>
      </div>

      <section class="editor-panel">
        <div class="editor-heading">
          <div class="editor-title-group">
            <span class="eyebrow">CAMPO SELEZIONATO</span>
            <h2>{{ selected?.path ?? 'Nessuna description selezionata' }}</h2>
            <p v-if="selected">Modifica il testo qui sotto. Il contenuto aggiornato verrà mantenuto nel JSON originale.</p>
          </div>
          <span v-if="selected" class="field-counter">DESCRIPTION {{ selectedIndex }} / {{ descriptions.length }}</span>
        </div>

        <div v-if="selected" class="editor-surface">
          <div class="word-toolbar" role="toolbar" aria-label="Formattazione Markdown">
            <div class="toolbar-group">
              <button type="button" title="Titolo 1" @mousedown.prevent @click="applyLinePrefix('# ', 'heading')">H1</button>
              <button type="button" title="Titolo 2" @mousedown.prevent @click="applyLinePrefix('## ', 'heading')">H2</button>
              <button type="button" title="Titolo 3" @mousedown.prevent @click="applyLinePrefix('### ', 'heading')">H3</button>
            </div>
            <span class="toolbar-divider"></span>
            <div class="toolbar-group">
              <button type="button" title="Grassetto" @mousedown.prevent @click="applyWrap('**')"><strong>B</strong></button>
              <button type="button" title="Corsivo" @mousedown.prevent @click="applyWrap('*')"><em>I</em></button>
              <button type="button" title="Barrato" @mousedown.prevent @click="applyWrap('~~')"><s>S</s></button>
              <button type="button" title="Codice in linea" @mousedown.prevent @click="applyWrap('`')"><span class="mono-icon">&lt;/&gt;</span></button>
            </div>
            <span class="toolbar-divider"></span>
            <div class="toolbar-group">
              <button type="button" title="Elenco puntato" @mousedown.prevent @click="applyLinePrefix('- ', 'bullet')">• Lista</button>
              <button type="button" title="Elenco numerato" @mousedown.prevent @click="applyLinePrefix('1. ', 'number')">1. Lista</button>
              <button type="button" title="Citazione" @mousedown.prevent @click="applyLinePrefix('> ', 'quote')">❝</button>
            </div>
            <span class="toolbar-divider"></span>
            <div class="toolbar-group">
              <button type="button" title="Inserisci link" @mousedown.prevent @click="insertLink">↗ Link</button>
              <button type="button" title="Blocco codice" @mousedown.prevent @click="insertCodeBlock">{ }</button>
              <button type="button" title="Linea orizzontale" @mousedown.prevent @click="insertHorizontalRule">―</button>
            </div>
            <div class="toolbar-spacer"></div>
          </div>

          <CodeMirror
            :key="selected.id"
            :model-value="selected.value"
            :extensions="extensions"
            class="markdown-editor"
            @ready="handleEditorReady"
            @update:model-value="handleEditorChange"
          />

          <div class="editor-status">
            <span>MARKDOWN · MODIFICA DIRETTA</span>
            <span>{{ selected.value.length }} caratteri · {{ selected.value.split('\n').length }} righe</span>
          </div>
          <details class="source-preview">
            <summary>Visualizza il valore Markdown sorgente</summary>
            <pre>{{ selected.value || 'La descrizione è vuota.' }}</pre>
          </details>
        </div>

        <div v-else class="no-selection">
          <span class="no-selection-mark">¶</span>
          <h3>Nessuna descrizione da modificare</h3>
          <p>Carica un JSON che contenga proprietà <code>description</code> testuali per iniziare.</p>
        </div>
      </section>
    </section>

    <footer>
      <span>JSON DESCRIPTION MANAGER</span>
      <span>{{ isVsCode ? 'LODESTAR · VS CODE WORKSPACE' : 'LODESTAR · CLIENT-SIDE WORKSPACE' }}</span>
    </footer>
  </main>
</template>

<style>
:root {
  --ls-anthracite: #3c3c3b;
  --ls-midnight: #01468a;
  --ls-glaucous: #6284bb;
  --ls-frost: #f2f2f2;
  --ls-gunmetal: #2a3142;
  --ls-pink: #ff168e;
  --ls-white: #ffffff;
  font-family: "Futura PT", Aptos, Arial, sans-serif;
  color: var(--ls-anthracite);
  background: var(--ls-frost);
  font-synthesis: none;
  text-rendering: optimizeLegibility;
}
* { box-sizing: border-box; }
body { margin: 0; min-width: 320px; background: var(--ls-frost); }
button, input { font: inherit; }
.app-shell { width: min(100% - 64px, 1600px); margin: 0 auto; }
.topbar { height: 72px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #d9dce1; position: relative; }
.topbar::after { content: ""; height: 2px; width: 84px; border-radius: 2px; background: var(--ls-pink); position: absolute; bottom: -1px; left: 0; }
.brand-lockup { display: flex; align-items: center; gap: 13px; }
.brand-accent { width: 4px; height: 32px; border-radius: 3px; background: var(--ls-pink); }
.brand-name { font-size: 15px; line-height: 1.1; font-weight: 600; letter-spacing: .075em; color: var(--ls-gunmetal); }
.brand-caption { color: #788190; margin-top: 5px; font-size: 9px; }
.brand-caption,.topbar-note,.eyebrow,.file-meta-label,.field-counter,.editor-status,footer { font-family: Aptos, Arial, sans-serif; font-size: 10px; letter-spacing: .105em; font-weight: 600; }
.topbar-note { color: #8a909a; }
.page-heading { display: flex; justify-content: space-between; align-items: end; gap: 24px; padding: 28px 0 24px; }
.eyebrow { color: var(--ls-midnight); font-size: 10px; }
.page-heading h1 { margin: 5px 0 4px; font-size: clamp(26px,3vw,34px); line-height: 1.1; font-weight: 600; letter-spacing: -.025em; color: var(--ls-anthracite); }
.page-heading p { margin: 0; color: #69717e; font-size: 14px; }
.page-actions { display: flex; align-items: end; gap: 9px; flex-wrap: wrap; justify-content: flex-end; }
.file-meta { display: flex; flex-direction: column; min-width: 150px; max-width: 210px; padding: 0 10px 3px 0; }
.file-meta-label { color: #8a909a; font-size: 9px; margin-bottom: 4px; }
.file-meta strong { color: var(--ls-gunmetal); font-size: 12px; font-weight: 600; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 38px; padding: 0 15px; border-radius: 5px; font-size: 12px; font-weight: 600; cursor: pointer; border: 1px solid transparent; white-space: nowrap; }
.button-primary { background: var(--ls-midnight); color: var(--ls-white); }
.button-primary:hover { background: #00396f; }
.button-primary:disabled { opacity: .4; cursor: not-allowed; }
.button-secondary { background: var(--ls-white); color: var(--ls-midnight); border-color: #cbd4df; }
.button-secondary:hover { border-color: var(--ls-glaucous); background: #f8faff; }
.button input,.empty-upload input { display: none; }
.message { padding: 11px 14px; margin: 0 0 14px; border-radius: 5px; font-size: 13px; }
.message-error { background: #fff0f5; color: #8d174e; border-left: 3px solid var(--ls-pink); }
.message-success { background: #eaf1fa; color: var(--ls-midnight); border-left: 3px solid var(--ls-glaucous); }
.workspace-grid { display: grid; grid-template-columns: minmax(255px, 300px) minmax(0,1fr); align-items: stretch; min-height: 690px; background: var(--ls-white); border: 1px solid #dfe2e7; border-radius: 8px; overflow: hidden; box-shadow: 0 8px 26px rgb(42 49 66 / 5%); }
.tree-panel { min-width: 0; background: #f9f9f9; border-right: 1px solid #e0e3e8; display: flex; flex-direction: column; padding: 22px 15px 15px; }
.tree-panel-heading { display: flex; align-items: center; justify-content: space-between; padding: 0 4px; }
.tree-panel-heading h2 { font-size: 19px; line-height: 1.2; margin: 4px 0 0; color: var(--ls-anthracite); font-weight: 600; }
.tree-total { background: #e6edf7; color: var(--ls-midnight); min-width: 28px; text-align: center; border-radius: 4px; padding: 4px 7px; font-size: 11px; font-weight: 600; }
.tree-help { margin: 12px 4px 18px; font-size: 12px; line-height: 1.5; color: #747d8a; }
.tree-scroll { min-height: 0; overflow: auto; flex: 1; padding-right: 4px; }
.tree-empty { padding: 14px 5px; font-size: 12px; line-height: 1.5; color: #777f8b; }
.tree-empty code,.no-selection code,.empty-state code { color: var(--ls-midnight); background: #e8edf5; border-radius: 3px; padding: 2px 4px; font-size: .92em; }
.reset-button { border: 0; border-top: 1px solid #e0e3e8; background: transparent; padding: 15px 4px 0; margin-top: 16px; text-align: left; color: var(--ls-midnight); font-size: 12px; font-weight: 600; cursor: pointer; }
.reset-button:hover { color: var(--ls-pink); }
.editor-panel { padding: 22px 24px 18px; min-width: 0; display: flex; flex-direction: column; }
.editor-heading { display: flex; align-items: start; justify-content: space-between; gap: 18px; margin-bottom: 16px; }
.editor-title-group { min-width: 0; }
.editor-heading h2 { margin: 5px 0 4px; font-size: 17px; font-weight: 600; color: var(--ls-gunmetal); overflow-wrap: anywhere; }
.editor-heading p { font-size: 12px; color: #7a828e; margin: 0; }
.field-counter { color: var(--ls-midnight); background: #edf2f9; border-radius: 4px; padding: 7px 9px; white-space: nowrap; font-size: 9px; }
.editor-surface { border: 1px solid #d9dee6; border-radius: 7px; overflow: hidden; background: var(--ls-white); }
.word-toolbar { min-height: 48px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 7px 10px; background: #f4f5f7; border-bottom: 1px solid #dfe3e9; }
.toolbar-group { display: inline-flex; align-items: center; gap: 3px; }
.toolbar-group button,.theme-button { height: 30px; min-width: 31px; border: 1px solid transparent; border-radius: 4px; padding: 0 8px; color: var(--ls-gunmetal); background: transparent; font-size: 12px; font-weight: 600; cursor: pointer; }
.toolbar-group button:hover,.theme-button:hover { background: var(--ls-white); border-color: #ccd5e1; color: var(--ls-midnight); }
.toolbar-group button:focus-visible,.theme-button:focus-visible,.button:focus-visible { outline: 2px solid var(--ls-glaucous); outline-offset: 2px; }
.mono-icon { font-family: Consolas, monospace; font-size: 10px; }
.toolbar-divider { width: 1px; height: 23px; background: #d3d8e0; }
.toolbar-spacer { flex: 1; }
.theme-button { border-color: #d5dbe4; background: white; color: var(--ls-midnight); font-size: 11px; }
.markdown-editor { width: 100%; text-align: left; }
.markdown-editor .cm-editor { height: 100%; color: var(--ls-anthracite); background: white; font-family: Aptos, Arial, sans-serif; font-size: 15px; line-height: 1.7; }
.markdown-editor .cm-scroller { overflow: auto; }
.markdown-editor .cm-content { padding: 24px 25px; caret-color: var(--ls-midnight); }
.markdown-editor .cm-gutters { background: #f8f9fa; color: #8a93a0; border-right: 1px solid #e4e7ec; }
.markdown-editor .cm-activeLineGutter,.markdown-editor .cm-activeLine { background: #f2f5fa; }
.markdown-editor .cm-cursor { border-left-color: var(--ls-pink); }
.markdown-editor .cm-selectionBackground { background: #dce8f8 !important; }
.editor-status { display: flex; justify-content: space-between; gap: 12px; padding: 10px 12px; color: #858d99; font-size: 9px; }
.source-preview { border-top: 1px solid #e7e9ed; padding: 0 12px; }
.source-preview summary { padding: 11px 0; color: var(--ls-midnight); cursor: pointer; font-size: 11px; font-weight: 600; }
.source-preview pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 240px; overflow: auto; padding: 12px; margin: 0 0 12px; background: #f7f8fa; border-radius: 4px; color: var(--ls-gunmetal); font: 12px/1.6 Consolas, monospace; }
.no-selection { flex: 1; min-height: 300px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 20px; background: #fafbfc; border: 1px dashed #cbd2dc; border-radius: 7px; }
.no-selection-mark { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: #eaf0f8; color: var(--ls-midnight); font-size: 24px; margin-bottom: 12px; }
.no-selection h3 { margin: 0 0 5px; font-size: 17px; color: var(--ls-gunmetal); }
.no-selection p { max-width: 360px; color: #747d8a; font-size: 12px; line-height: 1.5; }
.empty-state { min-height: 420px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 45px 20px; background: white; border: 1px solid #dfe2e7; border-radius: 8px; }
.empty-symbol { color: var(--ls-midnight); font: 600 25px Consolas, monospace; border: 1px solid #d5dce6; border-radius: 8px; padding: 13px 18px; margin-bottom: 18px; position: relative; }
.empty-symbol::after { content: ""; position: absolute; width: 28px; height: 3px; border-radius: 3px; background: var(--ls-pink); left: calc(50% - 14px); bottom: -2px; }
.empty-state h2 { margin: 7px 0; color: var(--ls-gunmetal); font-size: 23px; }
.empty-state p { max-width: 520px; color: #707987; font-size: 13px; line-height: 1.65; }
.empty-upload { margin-top: 12px; }
.privacy-note { margin-top: 17px; color: #8a929d; font-size: 11px; }
footer { display: flex; justify-content: space-between; padding: 18px 0 22px; color: #89909b; font-size: 9px; }
@media (max-width: 900px) {
  .app-shell { width: min(100% - 36px, 1600px); }
  .page-heading { align-items: flex-start; flex-direction: column; }
  .page-actions { width: 100%; justify-content: flex-start; }
  .workspace-grid { grid-template-columns: 250px minmax(0,1fr); }
  .editor-panel { padding: 18px 15px; }
  .word-toolbar { gap: 5px; }
}
@media (max-width: 680px) {
  .app-shell { width: min(100% - 24px, 1600px); }
  .topbar { height: 62px; }
  .brand-name { font-size: 12px; }
  .topbar-note { font-size: 8px; }
  .page-heading { padding: 22px 0 18px; }
  .page-actions { align-items: stretch; }
  .file-meta { width: 100%; max-width: none; }
  .page-actions .button { flex: 1; }
  .workspace-grid { grid-template-columns: 1fr; }
  .tree-panel { border-right: 0; border-bottom: 1px solid #e0e3e8; max-height: 290px; }
  .editor-panel { padding: 17px 11px; }
  .editor-heading { flex-direction: column; }
  .word-toolbar { align-items: flex-start; }
  .toolbar-spacer { display: none; }
  .markdown-editor .cm-content { padding: 18px 13px; }
  .editor-status { font-size: 8px; }
  footer { gap: 12px; font-size: 8px; }
}


/* Fixed viewport workspace: only the tree and editor content scroll. */
html, body, #app {
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
body { overflow: hidden; }
#app { min-height: 0; }
.app-shell {
  height: 100vh;
  height: 100dvh;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.topbar {
  flex: 0 0 62px;
  min-height: 62px;
}
.page-heading {
  flex: 0 0 auto;
  padding: 14px 0 13px;
  align-items: center;
}
.page-heading h1 { font-size: clamp(23px, 2.4vw, 30px); }
.page-heading p { font-size: 12px; }
.page-actions { flex-wrap: nowrap; }
.workspace-grid {
  flex: 1 1 0;
  min-height: 0;
  min-width: 0;
  height: auto;
  overflow: hidden;
}
.tree-panel, .editor-panel { min-height: 0; overflow: hidden; }
.tree-panel { padding-top: 16px; padding-bottom: 12px; }
.tree-help { margin-bottom: 12px; }
.tree-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
.editor-panel {
  display: flex;
  flex-direction: column;
  padding-top: 16px;
  padding-bottom: 12px;
}
.editor-heading { flex: 0 0 auto; margin-bottom: 12px; }
.editor-surface {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.word-toolbar { flex: 0 0 auto; }
.markdown-editor {
  flex: 1 1 0;
  min-height: 0;
  height: auto !important;
  overflow: hidden;
}
.markdown-editor .cm-editor {
  height: 100%;
  min-height: 0;
}
.markdown-editor .cm-scroller {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
}
.editor-status { flex: 0 0 auto; }
.source-preview { flex: 0 0 auto; }
.no-selection { min-height: 0; flex: 1 1 0; }
footer {
  flex: 0 0 29px;
  min-height: 29px;
  padding: 7px 0 6px;
}
.message {
  position: fixed;
  z-index: 60;
  top: 76px;
  right: 24px;
  max-width: min(460px, calc(100vw - 48px));
  margin: 0;
  box-shadow: 0 8px 26px rgb(42 49 66 / 12%);
}
.empty-state {
  flex: 1 1 0;
  min-height: 0;
  margin-bottom: 8px;
}

@media (max-width: 900px) {
  .app-shell { width: min(100% - 36px, 1600px); }
  .page-heading {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px 18px;
  }
  .page-actions {
    width: auto;
    margin-left: auto;
    justify-content: flex-end;
  }
  .workspace-grid { grid-template-columns: 230px minmax(0,1fr); }
  .editor-panel { padding: 14px 12px 10px; }
  .word-toolbar { gap: 4px; padding: 6px; }
}

@media (max-width: 680px) {
  .app-shell { width: calc(100% - 20px); }
  .topbar { flex-basis: 54px; min-height: 54px; }
  .brand-name { font-size: 11px; }
  .brand-caption { font-size: 8px; }
  .page-heading {
    flex: 0 0 auto;
    padding: 9px 0;
    gap: 7px;
  }
  .page-heading > div:first-child { min-width: 0; }
  .page-heading h1 { font-size: 20px; margin: 2px 0; }
  .page-heading p { display: none; }
  .page-heading .eyebrow { font-size: 8px; }
  .page-actions { gap: 5px; }
  .file-meta { display: none; }
  .page-actions .button {
    min-height: 32px;
    padding: 0 8px;
    font-size: 10px;
    flex: 0 1 auto;
  }
  .workspace-grid {
    grid-template-columns: minmax(0,1fr);
    grid-template-rows: minmax(112px, 25%) minmax(0,1fr);
    gap: 0;
  }
  .tree-panel {
    max-height: none;
    padding: 9px 10px 8px;
    border-right: 0;
    border-bottom: 1px solid #e0e3e8;
  }
  .tree-panel-heading h2 { font-size: 15px; }
  .tree-help { display: none; }
  .tree-scroll { margin-top: 5px; }
  .reset-button { display: none; }
  .editor-panel { padding: 9px 7px 7px; }
  .editor-heading { margin-bottom: 7px; gap: 5px; }
  .editor-heading h2 { font-size: 12px; margin: 2px 0; }
  .editor-heading p { display: none; }
  .field-counter { padding: 5px 6px; font-size: 8px; }
  .word-toolbar { gap: 2px; padding: 4px; }
  .toolbar-group { gap: 1px; }
  .toolbar-group button, .theme-button {
    height: 26px;
    min-width: 25px;
    padding: 0 5px;
    font-size: 10px;
  }
  .toolbar-divider { height: 18px; }
  .toolbar-spacer { display: none; }
  .theme-button { margin-left: auto; }
  .markdown-editor .cm-content { padding: 12px 9px; }
  .editor-status { padding: 5px 7px; font-size: 7px; }
  .source-preview summary { padding: 7px 0; font-size: 10px; }
  footer { flex-basis: 25px; min-height: 25px; padding: 5px 0; font-size: 7px; }
  .message { top: 58px; right: 10px; max-width: calc(100vw - 20px); }
  .empty-state { padding: 12px; }
  .empty-state p { font-size: 11px; margin: 5px auto; }
}



/* Persisted, resizable, fixed-viewport workspace. */
html, body, #app {
  width: 100%;
  height: 100%;
  min-width: 320px;
  min-height: 0;
  overflow: hidden;
}
body { overflow: hidden; }
#app { min-height: 0; }
.app-shell {
  width: 100%;
  max-width: none;
  height: 100vh;
  height: 100dvh;
  max-height: 100dvh;
  min-height: 0;
  margin: 0;
  padding: 0 24px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--app-background, #f2f2f2);
  color: var(--app-text, #3c3c3b);
}
.topbar {
  flex: 0 0 58px;
  min-height: 58px;
  height: 58px;
}
.topbar-meta { display: flex; align-items: center; gap: 18px; }
.storage-status {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: #64705e;
  font: 600 10px Aptos, Arial, sans-serif;
  letter-spacing: .02em;
}
.storage-dot { width: 7px; height: 7px; border-radius: 50%; background: #6284bb; }
.storage-error { color: #ff168e; }
.storage-error .storage-dot { background: #ff168e; }
.page-heading {
  flex: 0 0 auto;
  min-height: 72px;
  padding: 10px 0 12px;
  align-items: center;
}
.page-heading h1 { font-size: clamp(22px, 2.4vw, 30px); }
.page-heading p { font-size: 12px; }
.page-actions { flex-wrap: nowrap; gap: 7px; }
.page-actions .button { min-height: 34px; padding: 0 12px; font-size: 11px; }
.workspace-grid {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  height: auto;
  display: grid;
  grid-template-columns: minmax(220px, var(--sidebar-width, 292px)) 7px minmax(0, 1fr);
  align-items: stretch;
  overflow: hidden;
}
.tree-panel {
  grid-column: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 14px 13px 10px;
}
.tree-panel-heading { flex: 0 0 auto; }
.tree-help { flex: 0 0 auto; margin: 9px 4px 10px; }
.tree-scroll {
  flex: 1 1 0;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
.tree-empty { flex: 1 1 auto; overflow: auto; }
.reset-button { flex: 0 0 auto; margin-top: 10px; }
.resize-handle {
  grid-column: 2;
  min-width: 7px;
  width: 7px;
  position: relative;
  z-index: 4;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
  background: transparent;
  outline: none;
}
.resize-handle::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 3px;
  width: 1px;
  background: #d6dbe2;
  transition: background .12s ease, width .12s ease;
}
.resize-handle span {
  position: absolute;
  width: 3px;
  height: 34px;
  left: 2px;
  top: 50%;
  transform: translateY(-50%);
  border-radius: 4px;
  background: transparent;
}
.resize-handle:hover::before,
.resize-handle:focus-visible::before,
.resize-handle:active::before {
  left: 2px;
  width: 3px;
  background: var(--ls-glaucous);
}
.resize-handle:hover span,
.resize-handle:focus-visible span { background: var(--ls-pink); }
.resize-handle:focus-visible { outline: none; }
.editor-panel {
  grid-column: 3;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 14px 18px 9px;
}
.editor-heading { flex: 0 0 auto; margin-bottom: 10px; }
.editor-surface {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.word-toolbar { flex: 0 0 auto; }
.markdown-editor {
  flex: 1 1 0;
  min-height: 0;
  height: auto !important;
  overflow: hidden;
}
.markdown-editor .cm-editor { height: 100%; min-height: 0; }
.markdown-editor .cm-scroller {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
}
.editor-status { flex: 0 0 auto; }
.source-preview {
  flex: 0 0 auto;
  max-height: 34vh;
  overflow: auto;
}
.no-selection { min-height: 0; flex: 1 1 0; }
footer {
  flex: 0 0 24px;
  min-height: 24px;
  padding: 4px 0 5px;
}
.message {
  position: fixed;
  z-index: 60;
  top: 68px;
  right: 24px;
  max-width: min(460px, calc(100vw - 48px));
  margin: 0;
  box-shadow: 0 8px 26px rgb(42 49 66 / 12%);
}
.empty-state {
  flex: 1 1 0;
  min-height: 0;
  margin-bottom: 6px;
}

/* Lodestar dark theme: Gunmetal and Anthracite surfaces, Frost Grey text. */
:root[data-theme='dark'] {
  --app-background: #2a3142;
  --app-text: #f2f2f2;
  --app-muted: #d4d7df;
  --app-surface: #3c3c3b;
  --app-surface-raised: #2a3142;
  --app-border: #6284bb;
  --app-hover: #01468a;
  color-scheme: dark;
}
:root[data-theme='light'] {
  --app-background: #f2f2f2;
  --app-text: #3c3c3b;
  --app-muted: #69717e;
  --app-surface: #ffffff;
  --app-surface-raised: #f9f9f9;
  --app-border: #dfe2e7;
  --app-hover: #e8eef7;
  color-scheme: light;
}
body { background: var(--app-background, #f2f2f2); }
.theme-dark {
  background: var(--app-background);
  color: var(--app-text);
}
.theme-dark .topbar { border-bottom-color: #6284bb; }
.theme-dark .brand-name,
.theme-dark .page-heading h1,
.theme-dark .file-meta strong,
.theme-dark .tree-panel-heading h2,
.theme-dark .editor-heading h2,
.theme-dark .no-selection h3 { color: #f2f2f2; }
.theme-dark .brand-caption,
.theme-dark .topbar-note,
.theme-dark .file-meta-label,
.theme-dark .page-heading p,
.theme-dark .tree-help,
.theme-dark .editor-heading p,
.theme-dark .no-selection p,
.theme-dark footer { color: #d4d7df; }
.theme-dark .storage-status { color: #f2f2f2; }
.theme-dark .eyebrow { color: #f2f2f2; }
.theme-dark .workspace-grid { background: #2a3142; border-color: #6284bb; }
.theme-dark .tree-panel { background: #3c3c3b; border-right-color: #6284bb; }
.theme-dark .tree-panel {
  --tree-text: #f2f2f2;
  --tree-muted: #d4d7df;
  --tree-hover: #01468a;
  --tree-count-bg: #2a3142;
  --tree-count-text: #f2f2f2;
  --tree-icon: #f2f2f2;
  --tree-indicator: #f2f2f2;
  --tree-active-bg: #01468a;
  --tree-active-border: #6284bb;
}
.theme-dark .tree-total,
.theme-dark .field-counter { color: #f2f2f2; background: #01468a; }
.theme-dark .tree-empty,
.theme-dark .tree-empty code { color: #f2f2f2; }
.theme-dark .reset-button { border-top-color: #6284bb; color: #f2f2f2; }
.theme-dark .reset-button:hover { color: #ff168e; }
.theme-dark .resize-handle::before { background: #6284bb; }
.theme-dark .resize-handle:hover::before,
.theme-dark .resize-handle:focus-visible::before,
.theme-dark .resize-handle:active::before { background: #ff168e; }
.theme-dark .editor-panel { background: #2a3142; }
.theme-dark .editor-surface { background: #2a3142; border-color: #6284bb; }
.theme-dark .word-toolbar { background: #3c3c3b; border-bottom-color: #6284bb; }
.theme-dark .toolbar-group button { color: #f2f2f2; }
.theme-dark .toolbar-group button:hover { color: #f2f2f2; background: #01468a; border-color: #6284bb; }
.theme-dark .toolbar-divider { background: #6284bb; }
.theme-dark .markdown-editor .cm-editor { background: #2a3142; color: #f2f2f2; }
.theme-dark .markdown-editor .cm-gutters { background: #3c3c3b; color: #d4d7df; border-right-color: #6284bb; }
.theme-dark .markdown-editor .cm-activeLineGutter,
.theme-dark .markdown-editor .cm-activeLine { background: #3c3c3b; }
.theme-dark .markdown-editor .cm-cursor { border-left-color: #ff168e; }
.theme-dark .editor-status { color: #d4d7df; }
.theme-dark .source-preview { border-top-color: #6284bb; }.theme-dark .source-preview summary { color: #f2f2f2; }.theme-dark .source-preview pre { color: #f2f2f2; background: #3c3c3b; border: 1px solid #6284bb; }
.theme-dark .no-selection { background: #3c3c3b; border-color: #6284bb; }
.theme-dark .no-selection-mark { color: #f2f2f2; background: #01468a; }
.theme-dark .empty-state { background: #3c3c3b; border-color: #6284bb; color: #f2f2f2; }
.theme-dark .empty-state h2,
.theme-dark .empty-state p,
.theme-dark .privacy-note { color: #f2f2f2; }
.theme-dark .empty-state code { color: #f2f2f2; background: #01468a; }
.theme-dark .empty-symbol { color: #f2f2f2; border-color: #6284bb; }
.button-theme {
  color: #01468a;
  background: #ffffff;
  border: 1px solid #cbd4df;
}
.button-theme:hover { background: #f2f2f2; border-color: #6284bb; }
.theme-dark .button-secondary,
.theme-dark .button-theme { color: #f2f2f2; background: #3c3c3b; border-color: #6284bb; }
.theme-dark .button-secondary:hover,
.theme-dark .button-theme:hover { background: #01468a; border-color: #6284bb; }
.theme-dark .button-primary { color: #f2f2f2; background: #01468a; }
.theme-dark .button-primary:hover { background: #6284bb; color: #2a3142; }
.theme-dark .message-success { color: #f2f2f2; background: #01468a; border-left-color: #ff168e; }
.theme-dark .message-error { color: #f2f2f2; background: #3c3c3b; border-left-color: #ff168e; }
.theme-dark footer { border-top-color: #6284bb; }

/* Fixed viewport and independent scroll areas on compact screens. */
@media (max-width: 900px) {
  .app-shell { padding: 0 18px; }
  .page-heading {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 14px;
  }
  .page-actions { width: auto; margin-left: auto; justify-content: flex-end; }
  .workspace-grid { grid-template-columns: minmax(220px, var(--sidebar-width, 250px)) 7px minmax(0,1fr); }
  .editor-panel { padding: 12px 10px 8px; }
  .word-toolbar { gap: 4px; padding: 5px; }
}
@media (max-width: 680px) {
  .app-shell { padding: 0 10px; }
  .topbar { flex-basis: 50px; min-height: 50px; }
  .brand-name { font-size: 10px; }
  .brand-caption { font-size: 8px; }
  .topbar-meta { gap: 8px; }
  .storage-status { font-size: 8px; }
  .topbar-note { display: none; }
  .page-heading {
    min-height: 56px;
    padding: 6px 0;
    gap: 4px;
  }
  .page-heading > div:first-child { min-width: 0; }
  .page-heading h1 { font-size: 19px; margin: 2px 0; }
  .page-heading p { display: none; }
  .page-heading .eyebrow { font-size: 8px; }
  .page-actions { gap: 4px; }
  .file-meta { display: none; }
  .page-actions .button { min-height: 30px; padding: 0 7px; font-size: 9px; }
  .workspace-grid {
    grid-template-columns: minmax(0,1fr);
    grid-template-rows: minmax(105px, 24%) minmax(0,1fr);
  }
  .tree-panel {
    grid-column: 1;
    grid-row: 1;
    border-right: 0;
    border-bottom: 1px solid #e0e3e8;
    padding: 7px 8px 5px;
  }
  .theme-dark .tree-panel { border-bottom-color: #6284bb; }
  .tree-panel-heading h2 { font-size: 14px; }
  .tree-help { display: none; }
  .tree-scroll { margin-top: 4px; }
  .reset-button { display: none; }
  .resize-handle { display: none; }
  .editor-panel {
    grid-column: 1;
    grid-row: 2;
    padding: 8px 6px 5px;
  }
  .editor-heading { margin-bottom: 6px; gap: 5px; }
  .editor-heading h2 { font-size: 11px; margin: 2px 0; }
  .editor-heading p { display: none; }
  .field-counter { padding: 4px 5px; font-size: 7px; }
  .word-toolbar { gap: 2px; padding: 3px; }
  .toolbar-group { gap: 1px; }
  .toolbar-group button { height: 24px; min-width: 23px; padding: 0 4px; font-size: 9px; }
  .toolbar-divider { height: 17px; }
  .markdown-editor .cm-content { padding: 10px 8px; }
  .editor-status { padding: 4px 6px; font-size: 7px; }
  .source-preview summary { padding: 6px 0; font-size: 9px; }
  footer { flex-basis: 22px; min-height: 22px; padding: 3px 0; font-size: 7px; }
  .message { top: 54px; right: 8px; max-width: calc(100vw - 16px); }
  .empty-state { padding: 10px; }
  .empty-state p { font-size: 10px; margin: 4px auto; }
}
@media (max-height: 650px) {
  .topbar { flex-basis: 48px; min-height: 48px; }
  .page-heading { min-height: 58px; padding: 5px 0; }
  .page-heading h1 { font-size: 22px; }
  .tree-panel { padding-top: 8px; }
  .editor-panel { padding-top: 8px; }
  .editor-heading { margin-bottom: 6px; }
  .field-counter { padding: 4px 6px; }
  footer { flex-basis: 20px; min-height: 20px; padding: 2px 0; }
}

</style>
