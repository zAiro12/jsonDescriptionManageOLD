<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { EditorView } from '@codemirror/view'
import { Codemirror as CodeMirror } from 'vue-codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { oneDark } from '@codemirror/theme-one-dark'

type ThemeMode = 'dark' | 'light'

const props = defineProps<{
  modelValue: string
  theme: ThemeMode
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const editorView = shallowRef<EditorView | null>(null)
const extensions = computed(() => [
  markdown(),
  EditorView.lineWrapping,
  ...(props.theme === 'dark' ? [oneDark] : []),
])

function handleEditorReady(payload: { view: EditorView }) {
  editorView.value = payload.view
}

function handleEditorChange(value: string) {
  emit('update:modelValue', value)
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
</script>

<template>
  <div class="editor-surface">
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
      :model-value="modelValue"
      :extensions="extensions"
      class="markdown-editor"
      @ready="handleEditorReady"
      @update:model-value="handleEditorChange"
    />

    <div class="editor-status">
      <span>MARKDOWN · MODIFICA DIRETTA</span>
      <span>{{ modelValue.length }} caratteri · {{ modelValue.split('\n').length }} righe</span>
    </div>
    <details class="source-preview">
      <summary>Visualizza il valore Markdown sorgente</summary>
      <pre>{{ modelValue || 'La descrizione è vuota.' }}</pre>
    </details>
  </div>
</template>
