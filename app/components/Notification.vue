<script setup lang="ts">
type NotificationType = 'success' | 'error' | 'info'

const props = defineProps<{
  type: NotificationType
  message: string
  duration?: number
}>()

const emit = defineEmits<{ close: [] }>()

const duration = props.duration ?? 5000

let timer: ReturnType<typeof setTimeout> | undefined

onMounted(() => {
  timer = setTimeout(() => emit('close'), duration)
})

onUnmounted(() => {
  if (timer) clearTimeout(timer)
})

const colors: Record<NotificationType, { bg: string; border: string; text: string }> = {
  success: { bg: 'bg-[#1f2428]', border: 'border-[#238636]', text: 'text-[#3fb950]' },
  error: { bg: 'bg-[#1f2428]', border: 'border-[#da3633]', text: 'text-[#f85149]' },
  info: { bg: 'bg-[#1f2428]', border: 'border-[#1f6feb]', text: 'text-[#58a6ff]' }
}

const style = computed(() => colors[props.type])
</script>

<template>
  <div class="fixed bottom-6 right-6 z-50 animate-slide-in-up">
    <div :class="[style.bg, style.border, style.text, 'border rounded-lg shadow-2xl p-4 min-w-[320px] max-w-[400px]']">
      <div class="flex items-start gap-3">
        <div class="flex-shrink-0 mt-0.5">
          <svg v-if="type === 'success'" class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
          </svg>
          <svg v-else-if="type === 'error'" class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clip-rule="evenodd" />
          </svg>
          <svg v-else class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
          </svg>
        </div>
        <div class="flex-1">
          <p class="text-sm font-mono leading-relaxed">{{ message }}</p>
        </div>
        <button class="flex-shrink-0 text-[#8b949e] hover:text-[#c9d1d9] transition-colors" @click="emit('close')">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>
    </div>
  </div>
</template>
