<script setup lang="ts">
import { ref, watch } from 'vue'

export type DescriptionTreeItem = {
  id: string
  label: string
  kind: 'branch' | 'description'
  path?: string
  count?: number
  children?: DescriptionTreeItem[]
}

const props = defineProps<{ node: DescriptionTreeItem; selectedId: string }>()
defineEmits<{ select: [id: string] }>()

const EXPANDED_PREFIX = 'jsonDescriptionManager.tree.'
function readExpandedState(id: string): boolean {
  try {
    const saved = window.localStorage.getItem(EXPANDED_PREFIX + id)
    return saved === null ? true : saved === 'true'
  } catch {
    return true
  }
}
const expanded = ref(readExpandedState(props.node.id))

watch(expanded, (value) => {
  try {
    window.localStorage.setItem(EXPANDED_PREFIX + props.node.id, String(value))
  } catch {
    // Tree expansion is a convenience preference; ignore storage quota errors.
  }
})
</script>

<template>
  <div class="tree-node">
    <template v-if="node.kind === 'branch'">
      <button type="button" class="tree-branch" :aria-expanded="expanded" @click="expanded = !expanded">
        <span class="tree-chevron" :class="{ collapsed: !expanded }">⌄</span>
        <span class="tree-folder" aria-hidden="true">▰</span>
        <span class="tree-branch-label">{{ node.label }}</span>
        <span class="tree-count">{{ node.count }}</span>
      </button>
      <div v-if="expanded" class="tree-children">
        <DescriptionTreeNode
          v-for="child in node.children"
          :key="child.id"
          :node="child"
          :selected-id="selectedId"
          @select="$emit('select', $event)"
        />
      </div>
    </template>

    <button
      v-else
      type="button"
      class="tree-description"
      :class="{ active: selectedId === node.id }"
      :title="node.path"
      @click="$emit('select', node.id)"
    >
      <span class="tree-leaf-icon" aria-hidden="true">¶</span>
      <span class="tree-leaf-copy">
        <strong>description</strong>
        <small>{{ node.path }}</small>
      </span>
      <span class="tree-active-indicator" aria-hidden="true"></span>
    </button>
  </div>
</template>

<style scoped>
.tree-node { min-width: 0; }
.tree-branch,.tree-description { width: 100%; min-width: 0; display: flex; align-items: center; gap: 8px; border: 1px solid transparent; border-radius: 4px; text-align: left; cursor: pointer; }
.tree-branch { min-height: 34px; padding: 5px 7px; background: transparent; color: var(--tree-text, #2a3142); }
.tree-branch:hover { background: var(--tree-hover, #edf1f6); }
.tree-chevron { width: 12px; color: var(--tree-muted, #7d8794); font-size: 13px; transition: transform .12s ease; }
.tree-chevron.collapsed { transform: rotate(-90deg); }
.tree-folder { color: var(--ls-glaucous, #6284bb); font-size: 12px; }
.tree-branch-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; }
.tree-count { background: var(--tree-count-bg, #e9edf3); border-radius: 3px; padding: 2px 5px; color: var(--tree-count-text, #687485); font: 10px Aptos, Arial, sans-serif; }
.tree-children { margin-left: 11px; padding-left: 9px; border-left: 1px solid #d9dee6; }
.tree-description { min-height: 42px; margin: 2px 0; padding: 5px 7px; background: transparent; color: var(--tree-text, #3c3c3b); position: relative; }
.tree-description:hover { background: var(--tree-hover, #edf2f8); }
.tree-description.active { background: var(--tree-active-bg, #e8eef7); border-color: var(--tree-active-border, #d6e0ef); }
.tree-description.active::before { content: ""; position: absolute; left: -1px; top: 5px; bottom: 5px; width: 3px; background: #ff168e; border-radius: 2px; }
.tree-leaf-icon { color: var(--tree-icon, #01468a); font-size: 16px; width: 14px; text-align: center; }
.tree-leaf-copy { flex: 1; min-width: 0; }
.tree-leaf-copy strong,.tree-leaf-copy small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tree-leaf-copy strong { font-size: 11px; font-weight: 600; }
.tree-leaf-copy small { margin-top: 2px; color: var(--tree-muted, #7d8794); font: 9px Aptos, Arial, sans-serif; }
.tree-active-indicator { width: 6px; height: 6px; border-radius: 50%; background: transparent; }
.tree-description.active .tree-active-indicator { background: var(--tree-indicator, #01468a); }
</style>
