<script setup lang="ts">
interface ChatLog {
  id: string
  timestamp: number
  user: string
  question: string
  answer: string
  reference?: string
  status: 'success' | 'no_data' | 'error'
  category?: string
  feedback?: 'like' | 'dislike' | null
}

const toTimestamp = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null
    const numericValue = Number(trimmed)
    if (!Number.isNaN(numericValue)) {
      return numericValue < 1e12 ? numericValue * 1000 : numericValue
    }
    const parsed = Date.parse(trimmed)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

const getUserInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

const getUserColor = (name: string): string => {
  const colors = ['#1f6feb', '#238636', '#9e6a03', '#8250df', '#bf4b8a', '#0a6da8', '#1a7f37', '#c9510c']
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

const logs = ref<ChatLog[]>([])
const isFetching = ref(true)
const searchTerm = ref('')
const statusFilter = ref('all')
const categoryFilter = ref('all')
const userFilter = ref('all')
const expandedId = ref<string | null>(null)
const notification = ref<{ show: boolean; type: 'success' | 'error' | 'info'; message: string }>({
  show: false, type: 'info', message: ''
})

const userDropdownOpen = ref(false)
const categoryDropdownOpen = ref(false)

const fetchData = async () => {
  isFetching.value = true
  try {
    const response = await fetch('/api/chat-logs')
    if (response.ok) {
      const result = await response.json()
      let rawLogs: any[] = []
      if (result && result.status === 'success' && Array.isArray(result.data)) {
        rawLogs = result.data
      } else if (Array.isArray(result)) {
        rawLogs = result
      }
      const mappedLogs: ChatLog[] = rawLogs.map((item: any) => {
        const isAnswered = item.is_answered === true
        return {
          id: String(item.id || Math.random().toString(36).substr(2, 9)),
          timestamp: toTimestamp(item.created_at || item.timestamp) || Date.now(),
          user: item.user_name || item.user || 'Unknown User',
          question: item.question || '',
          answer: !isAnswered && (!item.answer || item.answer.includes('ไม่พบข้อมูล'))
            ? 'ขออภัยค่ะ ไม่พบข้อมูลที่เกี่ยวข้องในฐานข้อมูล 😓'
            : (item.answer || ''),
          reference: item.docs || '',
          status: isAnswered ? 'success' : 'no_data',
          category: item.category || 'ไม่มีหมวดหมู่',
          feedback: item.feedback === 'NFB' ? null : item.feedback
        }
      })
      mappedLogs.sort((a, b) => b.timestamp - a.timestamp)
      logs.value = mappedLogs
    } else {
      throw new Error('Failed to fetch logs')
    }
  } catch (error) {
    console.error('Dashboard data error:', error)
    notification.value = { show: true, type: 'error', message: 'ไม่สามารถเชื่อมต่อเพื่อดึงประวัติการสนทนาได้' }
  } finally {
    isFetching.value = false
  }
}

onMounted(fetchData)

const filteredLogs = computed(() => logs.value.filter((log) => {
  const matchesSearch = searchTerm.value === '' ||
    log.question.toLowerCase().includes(searchTerm.value.toLowerCase()) ||
    log.user.toLowerCase().includes(searchTerm.value.toLowerCase()) ||
    log.answer.toLowerCase().includes(searchTerm.value.toLowerCase())
  const matchesStatus = statusFilter.value === 'all' || log.status === statusFilter.value
  const matchesCategory = categoryFilter.value === 'all' || log.category === categoryFilter.value
  const matchesUser = userFilter.value === 'all' || log.user === userFilter.value
  return matchesSearch && matchesStatus && matchesCategory && matchesUser
}))

const stats = computed(() => ({
  total: logs.value.length,
  success: logs.value.filter((l) => l.status === 'success').length,
  noData: logs.value.filter((l) => l.status === 'no_data').length,
  liked: logs.value.filter((l) => l.feedback === 'like').length,
  disliked: logs.value.filter((l) => l.feedback === 'dislike').length
}))

const categories = computed(() => Array.from(new Set(logs.value.map((l) => l.category).filter(Boolean))) as string[])
const users = computed(() => Array.from(new Set(logs.value.map((l) => l.user).filter(Boolean))) as string[])

const formatTime = (ts: number) => new Date(ts).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })
const formatDate = (ts: number) => new Date(ts).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })

const toggleExpand = (id: string) => { expandedId.value = expandedId.value === id ? null : id }

const statusOptions = computed(() => [
  { value: 'all', label: 'ทั้งหมด', count: logs.value.length },
  { value: 'success', label: 'สำเร็จ', count: stats.value.success },
  { value: 'no_data', label: 'ไม่มีข้อมูล', count: stats.value.noData }
])

onMounted(() => {
  const handler = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    if (!target.closest('[data-dropdown="user"]')) userDropdownOpen.value = false
    if (!target.closest('[data-dropdown="category"]')) categoryDropdownOpen.value = false
  }
  document.addEventListener('mousedown', handler)
  onUnmounted(() => document.removeEventListener('mousedown', handler))
})
</script>

<template>
  <div class="min-h-screen bg-[#0d1117] text-[#c9d1d9] font-sans selection:bg-[#58a6ff]/30 selection:text-white">
    <!-- Header -->
    <header class="h-16 border-b border-[#21262d] bg-[#161b22]/90 backdrop-blur-xl sticky top-0 z-30 flex items-center justify-between px-6">
      <div class="flex items-center gap-3">
        <NuxtLink to="/admin" class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[#8b949e] hover:text-[#c9d1d9] hover:bg-[#21262d] transition-all text-sm">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
          <span class="hidden sm:inline">กลับ</span>
        </NuxtLink>
        <span class="text-[#30363d]">/</span>
        <div class="flex items-center gap-2">
          <div class="w-7 h-7 rounded-lg bg-[#1f6feb]/20 border border-[#1f6feb]/30 flex items-center justify-center">
            <svg class="w-4 h-4 text-[#58a6ff]" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M18 10c0 3.866-3.582 7-8 7a8.841 8.841 0 01-4.083-.98L2 17l1.338-3.123C2.493 12.767 2 11.434 2 10c0-3.866 3.582-7 8-7s8 3.134 8 7zM7 9H5v2h2V9zm8 0h-2v2h2V9zM9 9h2v2H9V9z" clip-rule="evenodd" /></svg>
          </div>
          <h1 class="text-sm font-semibold text-[#e6edf3]">Chat History</h1>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <span v-if="!isFetching" class="hidden sm:flex items-center gap-1.5 text-xs text-[#8b949e] bg-[#21262d] px-3 py-1.5 rounded-full border border-[#30363d]">
          <span class="w-1.5 h-1.5 rounded-full bg-[#3fb950] animate-pulse inline-block" />
          {{ filteredLogs.length }} รายการ
        </span>
        <button
          :disabled="isFetching"
          class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] text-[#8b949e] hover:text-[#c9d1d9] transition-all text-sm disabled:opacity-50"
          @click="fetchData"
        >
          <svg :class="`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          <span class="hidden sm:inline">รีเฟรช</span>
        </button>
      </div>
    </header>

    <main class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <!-- Stat Cards -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div class="relative overflow-hidden rounded-xl bg-[#161b22] border border-[#30363d] p-5 group hover:border-[#58a6ff]/40 transition-all">
          <div class="absolute inset-0 bg-gradient-to-br from-[#58a6ff]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <div class="flex items-start justify-between mb-3">
            <span class="text-xs font-normal text-[#8b949e] uppercase tracking-wider">ทั้งหมด</span>
            <div class="w-8 h-8 rounded-lg bg-[#1f6feb]/15 flex items-center justify-center">
              <svg class="w-4 h-4 text-[#58a6ff]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
            </div>
          </div>
          <p class="text-3xl font-bold text-[#e6edf3] tabular-nums">{{ isFetching ? '—' : stats.total }}</p>
          <p class="text-xs text-[#8b949e] mt-1">คำถามทั้งหมด</p>
        </div>

        <div class="relative overflow-hidden rounded-xl bg-[#161b22] border border-[#30363d] p-5 group hover:border-[#3fb950]/40 transition-all">
          <div class="absolute inset-0 bg-gradient-to-br from-[#238636]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <div class="flex items-start justify-between mb-3">
            <span class="text-xs font-normal text-[#8b949e] uppercase tracking-wider">ตอบสำเร็จ</span>
            <div class="w-8 h-8 rounded-lg bg-[#238636]/15 flex items-center justify-center">
              <svg class="w-4 h-4 text-[#3fb950]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
          </div>
          <p class="text-3xl font-bold text-[#3fb950] tabular-nums">{{ isFetching ? '—' : stats.success }}</p>
          <p class="text-xs text-[#8b949e] mt-1">ตอบได้สำเร็จ</p>
        </div>

        <div class="relative overflow-hidden rounded-xl bg-[#161b22] border border-[#30363d] p-5 group hover:border-[#f85149]/40 transition-all">
          <div class="absolute inset-0 bg-gradient-to-br from-[#f85149]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <div class="flex items-start justify-between mb-3">
            <span class="text-xs font-normal text-[#8b949e] uppercase tracking-wider">ไม่มีข้อมูล</span>
            <div class="w-8 h-8 rounded-lg bg-[#f85149]/15 flex items-center justify-center">
              <svg class="w-4 h-4 text-[#f85149]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
          </div>
          <p class="text-3xl font-bold text-[#f85149] tabular-nums">{{ isFetching ? '—' : stats.noData }}</p>
          <p class="text-xs text-[#8b949e] mt-1">ไม่พบข้อมูล</p>
        </div>

        <div class="relative overflow-hidden rounded-xl bg-[#161b22] border border-[#30363d] p-5 group hover:border-[#3fb950]/40 transition-all">
          <div class="absolute inset-0 bg-gradient-to-br from-[#238636]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <div class="flex items-start justify-between mb-3">
            <span class="text-xs font-normal text-[#8b949e] uppercase tracking-wider">ถูกใจ</span>
            <div class="w-8 h-8 rounded-lg bg-[#238636]/15 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" class="text-[#3fb950]"><path fill="currentColor" fill-rule="evenodd" d="M8.252 2H9a4 4 0 0 1 4 4v2h10.23l-2.917 14H1V10.5h4.752zM5.5 12.5H3V20h2.5z" clip-rule="evenodd" stroke-width="0.3" stroke="currentColor" /></svg>
            </div>
          </div>
          <p class="text-3xl font-bold text-[#3fb950] tabular-nums">{{ isFetching ? '—' : stats.liked }}</p>
          <p class="text-xs text-[#8b949e] mt-1">ผู้ใช้ถูกใจ</p>
        </div>

        <div class="relative overflow-hidden rounded-xl bg-[#161b22] border border-[#30363d] p-5 group hover:border-[#f85149]/40 transition-all">
          <div class="absolute inset-0 bg-gradient-to-br from-[#f85149]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <div class="flex items-start justify-between mb-3">
            <span class="text-xs font-normal text-[#8b949e] uppercase tracking-wider">ไม่ถูกใจ</span>
            <div class="w-8 h-8 rounded-lg bg-[#f85149]/15 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" class="text-[#f85149]" style="transform: rotate(180deg)"><path fill="currentColor" fill-rule="evenodd" d="M8.252 2H9a4 4 0 0 1 4 4v2h10.23l-2.917 14H1V10.5h4.752zM5.5 12.5H3V20h2.5z" clip-rule="evenodd" stroke-width="0.3" stroke="currentColor" /></svg>
            </div>
          </div>
          <p class="text-3xl font-bold text-[#f85149] tabular-nums">{{ isFetching ? '—' : stats.disliked }}</p>
          <p class="text-xs text-[#8b949e] mt-1">ผู้ใช้ไม่ถูกใจ</p>
        </div>
      </div>

      <!-- Search & Filters -->
      <div class="bg-[#161b22] border border-[#30363d] rounded-xl p-4 space-y-3">
        <div class="flex gap-3">
          <div class="relative flex-1">
            <div class="absolute inset-y-0 left-3 flex items-center pointer-events-none text-[#8b949e]">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            </div>
            <input
              v-model="searchTerm"
              type="text"
              placeholder="ค้นหาคำถาม หรือคำตอบ..."
              class="w-full bg-[#0d1117] border border-[#30363d] rounded-lg py-2 pl-10 pr-9 text-sm placeholder:text-[#484f58] focus:outline-none focus:border-[#58a6ff] focus:ring-1 focus:ring-[#58a6ff]/30 transition-all"
            >
            <button v-if="searchTerm" class="absolute inset-y-0 right-3 flex items-center text-[#8b949e] hover:text-[#c9d1d9] transition-colors" @click="searchTerm = ''">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>

          <!-- User filter dropdown -->
          <div data-dropdown="user" class="relative">
            <button
              :class="`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all whitespace-nowrap ${userFilter !== 'all' ? 'bg-[#1f6feb]/15 border-[#1f6feb]/40 text-[#58a6ff]' : 'bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:border-[#8b949e] hover:text-[#c9d1d9]'}`"
              @click="userDropdownOpen = !userDropdownOpen"
            >
              <span class="w-3.5 h-3.5 flex-shrink-0 flex items-center justify-center">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" class="w-3.5 h-3.5"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
              </span>
              <span class="max-w-[120px] truncate">{{ userFilter === 'all' ? 'ทุกผู้ใช้' : userFilter }}</span>
              <svg :class="`w-3.5 h-3.5 transition-transform flex-shrink-0 ${userDropdownOpen ? 'rotate-180' : ''}`" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </button>
            <div v-if="userDropdownOpen" class="absolute top-full mt-1.5 right-0 z-50 w-52 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl py-1.5 overflow-y-auto max-h-64">
              <button
                v-for="item in [{ val: 'all', label: 'ทุกผู้ใช้' }, ...users.map((c) => ({ val: c, label: c }))]"
                :key="item.val"
                :class="`w-full text-left px-3 py-2 text-sm flex items-center gap-2.5 transition-colors ${userFilter === item.val ? 'bg-[#1f6feb]/15 text-[#58a6ff]' : 'text-[#c9d1d9] hover:bg-[#21262d]'}`"
                @click="userFilter = item.val; userDropdownOpen = false"
              >
                <svg v-if="userFilter === item.val" class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" /></svg>
                <span :class="`truncate ${userFilter === item.val ? '' : 'ml-[22px]'}`">{{ item.label }}</span>
              </button>
            </div>
          </div>

          <!-- Category filter dropdown -->
          <div data-dropdown="category" class="relative">
            <button
              :class="`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all whitespace-nowrap ${categoryFilter !== 'all' ? 'bg-[#1f6feb]/15 border-[#1f6feb]/40 text-[#58a6ff]' : 'bg-[#0d1117] border-[#30363d] text-[#8b949e] hover:border-[#8b949e] hover:text-[#c9d1d9]'}`"
              @click="categoryDropdownOpen = !categoryDropdownOpen"
            >
              <span class="w-3.5 h-3.5 flex-shrink-0 flex items-center justify-center">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" class="w-3.5 h-3.5"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
              </span>
              <span class="max-w-[120px] truncate">{{ categoryFilter === 'all' ? 'ทุกหมวดหมู่' : categoryFilter }}</span>
              <svg :class="`w-3.5 h-3.5 transition-transform flex-shrink-0 ${categoryDropdownOpen ? 'rotate-180' : ''}`" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </button>
            <div v-if="categoryDropdownOpen" class="absolute top-full mt-1.5 right-0 z-50 w-52 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl py-1.5 overflow-y-auto max-h-64">
              <button
                v-for="item in [{ val: 'all', label: 'ทุกหมวดหมู่' }, ...categories.map((c) => ({ val: c, label: c }))]"
                :key="item.val"
                :class="`w-full text-left px-3 py-2 text-sm flex items-center gap-2.5 transition-colors ${categoryFilter === item.val ? 'bg-[#1f6feb]/15 text-[#58a6ff]' : 'text-[#c9d1d9] hover:bg-[#21262d]'}`"
                @click="categoryFilter = item.val; categoryDropdownOpen = false"
              >
                <svg v-if="categoryFilter === item.val" class="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" /></svg>
                <span :class="`truncate ${categoryFilter === item.val ? '' : 'ml-[22px]'}`">{{ item.label }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Status pill tabs -->
        <div class="flex items-center gap-1 flex-wrap">
          <span class="text-[11px] text-[#8b949e] mr-1 uppercase tracking-wider">สถานะ:</span>
          <button
            v-for="opt in statusOptions"
            :key="opt.value"
            :class="`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-normal border transition-all
              ${statusFilter === opt.value
                ? opt.value === 'success' ? 'bg-[#238636]/20 border-[#238636]/50 text-[#3fb950]'
                  : opt.value === 'no_data' ? 'bg-[#f85149]/15 border-[#f85149]/40 text-[#f85149]'
                    : 'bg-[#58a6ff]/15 border-[#58a6ff]/40 text-[#58a6ff]'
                : 'bg-transparent border-[#30363d] text-[#8b949e] hover:border-[#8b949e] hover:text-[#c9d1d9]'}`"
            @click="statusFilter = opt.value"
          >
            <span
              v-if="opt.value !== 'all'"
              :class="`w-1.5 h-1.5 rounded-full ${statusFilter === opt.value ? (opt.value === 'success' ? 'bg-[#3fb950]' : 'bg-[#f85149]') : 'bg-[#484f58]'}`"
            />
            {{ opt.label }}
            <span :class="`text-[10px] tabular-nums ${statusFilter === opt.value ? 'opacity-80' : 'opacity-60'}`">{{ isFetching ? '…' : opt.count }}</span>
          </button>
        </div>
      </div>

      <!-- Table -->
      <div class="bg-[#161b22] rounded-xl border border-[#30363d] overflow-hidden">
        <div class="flex items-center justify-between px-5 py-3 border-b border-[#21262d]">
          <span class="text-xs font-semibold text-[#8b949e] uppercase tracking-wider">ประวัติการสนทนา</span>
          <span v-if="!isFetching" class="text-xs text-[#8b949e]">
            แสดง <span class="text-[#c9d1d9] font-medium">{{ filteredLogs.length }}</span> / {{ logs.length }} รายการ
          </span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-[#21262d]">
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider w-10" />
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">วันที่ / เวลา</th>
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">ผู้ใช้งาน</th>
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">คำถาม</th>
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider hidden md:table-cell">อ้างอิง</th>
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">Feedback</th>
                <th class="px-5 py-3 text-[11px] font-semibold text-[#8b949e] uppercase tracking-wider">สถานะ</th>
              </tr>
            </thead>
            <tbody>
              <template v-if="isFetching">
                <tr v-for="i in 6" :key="`skeleton-${i}`" class="border-b border-[#21262d]/60 animate-pulse">
                  <td class="px-5 py-4"><div class="w-4 h-4 bg-[#21262d] rounded" /></td>
                  <td class="px-5 py-4"><div class="w-20 h-4 bg-[#21262d] rounded" /></td>
                  <td class="px-5 py-4">
                    <div class="flex items-center gap-2">
                      <div class="w-7 h-7 bg-[#21262d] rounded-full" />
                      <div class="w-24 h-4 bg-[#21262d] rounded" />
                    </div>
                  </td>
                  <td class="px-5 py-4"><div class="w-48 h-4 bg-[#21262d] rounded" /></td>
                  <td class="px-5 py-4 hidden md:table-cell"><div class="w-16 h-4 bg-[#21262d] rounded" /></td>
                  <td class="px-5 py-4"><div class="w-14 h-5 bg-[#21262d] rounded-full" /></td>
                  <td class="px-5 py-4"><div class="w-20 h-5 bg-[#21262d] rounded-full" /></td>
                </tr>
              </template>

              <tr v-else-if="filteredLogs.length === 0">
                <td colspan="7" class="py-20 text-center">
                  <div class="flex flex-col items-center gap-3 text-[#8b949e]">
                    <div class="w-12 h-12 rounded-full bg-[#21262d] flex items-center justify-center">
                      <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                    </div>
                    <p class="text-sm font-medium">ไม่พบรายการที่ค้นหา</p>
                    <p class="text-xs text-[#484f58]">ลองเปลี่ยนตัวกรองหรือคำค้นหา</p>
                  </div>
                </td>
              </tr>

              <template v-else v-for="log in filteredLogs" :key="log.id">
                <tr
                  :class="`border-b border-[#21262d]/60 cursor-pointer transition-colors group ${expandedId === log.id ? 'bg-[#1c2128]' : 'hover:bg-[#1c2128]'}`"
                  @click="toggleExpand(log.id)"
                >
                  <td class="px-5 py-4 text-center">
                    <div :class="`w-5 h-5 rounded-full flex items-center justify-center mx-auto transition-all ${expandedId === log.id ? 'bg-[#58a6ff]/20 text-[#58a6ff]' : 'text-[#484f58] group-hover:text-[#8b949e]'}`">
                      <svg :class="`w-3 h-3 transition-transform ${expandedId === log.id ? 'rotate-180' : ''}`" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7" /></svg>
                    </div>
                  </td>

                  <td class="px-5 py-4 whitespace-nowrap">
                    <p class="text-xs font-medium text-[#e6edf3]">{{ formatTime(log.timestamp) }}</p>
                    <p class="text-[10px] text-[#8b949e] mt-0.5">{{ formatDate(log.timestamp) }}</p>
                  </td>

                  <td class="px-5 py-4 whitespace-nowrap">
                    <span class="text-sm font-normal text-[#8b949e] max-w-[120px] truncate block">{{ log.user }}</span>
                  </td>

                  <td class="px-5 py-4">
                    <p class="text-sm text-[#8b949e] truncate max-w-xs group-hover:text-[#c9d1d9] transition-colors">{{ log.question }}</p>
                  </td>

                  <td class="px-5 py-4 hidden md:table-cell">
                    <div v-if="log.reference" class="flex flex-wrap gap-1">
                      <span v-for="(doc, idx) in log.reference.split(',').slice(0, 2)" :key="idx" class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-normal bg-[#238636]/10 text-[#3fb950] border border-[#238636]/20">
                        {{ doc.trim() }}
                      </span>
                      <span v-if="log.reference.split(',').length > 2" class="text-[10px] text-[#8b949e]">+{{ log.reference.split(',').length - 2 }}</span>
                    </div>
                    <span v-else class="text-[#484f58] text-xs">—</span>
                  </td>

                  <td class="px-5 py-4 whitespace-nowrap">
                    <span v-if="log.feedback === 'like'" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#238636]/10 text-[#3fb950] border border-[#238636]/25 text-[11px] font-normal">
                      <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M8.252 2H9a4 4 0 0 1 4 4v2h10.23l-2.917 14H1V10.5h4.752zM5.5 12.5H3V20h2.5z" clip-rule="evenodd" stroke-width="0.3" stroke="currentColor" /></svg>
                      ถูกใจ
                    </span>
                    <span v-else-if="log.feedback === 'dislike'" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#f85149]/10 text-[#f85149] border border-[#f85149]/25 text-[11px] font-normal">
                      <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" style="transform: rotate(180deg)"><path fill="currentColor" fill-rule="evenodd" d="M8.252 2H9a4 4 0 0 1 4 4v2h10.23l-2.917 14H1V10.5h4.752zM5.5 12.5H3V20h2.5z" clip-rule="evenodd" stroke-width="0.3" stroke="currentColor" /></svg>
                      ไม่ถูกใจ
                    </span>
                    <span v-else class="text-[#484f58] text-xs">—</span>
                  </td>

                  <td class="px-5 py-4 whitespace-nowrap">
                    <span v-if="log.status === 'success'" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#238636]/15 text-[#3fb950] border border-[#238636]/25">
                      <span class="w-1.5 h-1.5 rounded-full bg-[#3fb950]" />
                      สำเร็จ
                    </span>
                    <span v-else-if="log.status === 'no_data'" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#f85149]/10 text-[#f85149] border border-[#f85149]/20">
                      <span class="w-1.5 h-1.5 rounded-full bg-[#f85149]" />
                      ไม่พบข้อมูล
                    </span>
                    <span v-else class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#8b949e]/10 text-[#8b949e] border border-[#8b949e]/20">
                      <span class="w-1.5 h-1.5 rounded-full bg-[#8b949e]" />
                      ขัดข้อง
                    </span>
                  </td>
                </tr>

                <tr v-if="expandedId === log.id" class="border-b border-[#21262d]/60">
                  <td colspan="7" class="px-6 py-0 bg-[#0d1117]/60">
                    <div class="max-w-3xl mx-auto py-8 space-y-6">
                      <div class="flex flex-col items-end gap-1.5">
                        <div class="flex items-center gap-2 text-[11px] text-[#8b949e]">
                          <span class="font-semibold text-[#58a6ff]">{{ log.user }}</span>
                          <span>·</span>
                          <span>{{ new Date(log.timestamp).toLocaleTimeString('th-TH') }}</span>
                        </div>
                        <div class="bg-[#1f6feb] text-white px-4 py-3 rounded-2xl rounded-tr-sm shadow-lg max-w-[82%] text-sm leading-relaxed">
                          {{ log.question }}
                        </div>
                      </div>

                      <div class="flex flex-col items-start gap-1.5">
                        <div class="flex items-center gap-2 text-[11px] text-[#8b949e]">
                          <div class="w-5 h-5 rounded-full overflow-hidden flex-shrink-0 bg-[#161b22] border border-[#30363d]">
                            <img src="/image/logo.png" alt="KURU Bot" class="w-full h-full object-cover">
                          </div>
                          <span class="font-semibold text-[#c9d1d9]">KURU Bot</span>
                        </div>
                        <div class="bg-[#161b22] border border-[#30363d] text-[#c9d1d9] px-4 py-3 rounded-2xl rounded-tl-sm shadow-lg max-w-[85%] text-sm leading-relaxed whitespace-pre-wrap">
                          {{ log.answer }}
                        </div>

                        <div class="flex flex-wrap items-center gap-3 mt-1 px-1">
                          <span v-if="log.category" class="inline-flex items-center gap-1.5 text-[11px] text-[#8b949e]">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" /></svg>
                            <span class="text-[#c9d1d9] font-medium">{{ log.category }}</span>
                          </span>
                          <span v-if="log.feedback === 'like'" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#238636]/10 text-[#3fb950] border border-[#238636]/25 text-[11px] font-normal">
                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M8.252 2H9a4 4 0 0 1 4 4v2h10.23l-2.917 14H1V10.5h4.752zM5.5 12.5H3V20h2.5z" clip-rule="evenodd" stroke-width="0.3" stroke="currentColor" /></svg>
                            ถูกใจ
                          </span>
                          <span v-else-if="log.feedback === 'dislike'" class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#f85149]/10 text-[#f85149] border border-[#f85149]/25 text-[11px] font-normal">
                            <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" style="transform: rotate(180deg)"><path fill="currentColor" fill-rule="evenodd" d="M8.252 2H9a4 4 0 0 1 4 4v2h10.23l-2.917 14H1V10.5h4.752zM5.5 12.5H3V20h2.5z" clip-rule="evenodd" stroke-width="0.3" stroke="currentColor" /></svg>
                            ไม่ถูกใจ
                          </span>
                          <span v-else class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#21262d] text-[#8b949e] border border-[#30363d] text-[11px] font-normal">😶 ไม่ระบุ</span>
                          <div v-if="log.reference" class="flex flex-wrap gap-1">
                            <span v-for="(doc, idx) in log.reference.split(',')" :key="idx" class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-normal bg-[#238636]/10 text-[#3fb950] border border-[#238636]/20">
                              {{ doc.trim() }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </main>

    <Notification
      v-if="notification.show"
      :type="notification.type"
      :message="notification.message"
      @close="notification.show = false"
    />
  </div>
</template>
