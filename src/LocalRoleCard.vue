<script setup lang="ts">
import { Monitor } from 'lucide-vue-next'

const props = defineProps<{ available: boolean; selected: boolean; name?: string }>()
const emit = defineEmits<{ select: []; restore: [] }>()

function switchRole() {
  if (props.selected) emit('restore')
  else if (props.available) emit('select')
}
</script>

<template>
  <div class="settings-group local-role" data-local-role>
    <h3 class="settings-group-title"><Monitor :size="16" aria-hidden="true" />本机角色</h3>
    <div class="local-role-row">
      <div role="status" aria-atomic="true">
        <strong><bdi>{{ name?.trim() || '本机角色包' }}</bdi></strong>
        <span>{{ available ? (selected ? '使用中' : '可切换') : (selected ? '已不可用' : '未检测到') }}</span>
      </div>
      <button v-if="available || selected" type="button" :data-local-role-select="!selected ? '' : undefined" :data-local-role-restore="selected ? '' : undefined" @click="switchRole">
        {{ selected ? '切回黑猫' : '使用此角色' }}
      </button>
    </div>
    <p v-if="!available">{{ selected ? '角色包无法加载，请切回黑猫。' : '本机没有可用的角色包，仍可使用内置小猫。' }}</p>
    <p v-else>仅在这台电脑上使用，不会改动小猫的配色。</p>
  </div>
</template>

<style scoped>
.local-role .settings-group-title { display: flex; align-items: center; gap: 6px; }
.local-role svg { color: var(--settings-action); }
.local-role-row, [role="status"] { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.local-role-row { justify-content: space-between; }
[role="status"] { min-inline-size: 0; font-size: 14px; }
strong { min-inline-size: 0; overflow-wrap: anywhere; }
span { padding: 2px 7px; border-radius: 8px; background: var(--settings-track); color: var(--settings-muted); font-size: 12px; }
button { min-block-size: 36px; padding: 6px 12px; font-size: 13px; color: var(--settings-action); background: var(--settings-selected); border: 1px solid currentColor; }
p { margin: 6px 0 0; color: var(--settings-muted); font-size: 13px; line-height: 1.5; }
</style>
