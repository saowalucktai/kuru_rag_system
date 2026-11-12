<script setup lang="ts">
interface NotificationState {
  show: boolean
  type: 'success' | 'error' | 'info'
  message: string
}

const username = ref('')
const password = ref('')
const isLoading = ref(false)
const notification = ref<NotificationState>({ show: false, type: 'info', message: '' })

const showNotification = (type: NotificationState['type'], message: string) => {
  notification.value = { show: true, type, message }
}

const handleSubmit = async () => {
  notification.value.show = false
  isLoading.value = true

  try {
    const data = await $fetch<{ success: boolean; message?: string }>('/api/auth/login', {
      method: 'POST',
      body: { username: username.value, password: password.value }
    })

    if (data.success) {
      showNotification('success', 'ล็อคอินเสร็จสิ้น กำลังพาไปยังหน้าผู้ดูแล...')
      setTimeout(() => {
        window.location.replace('/admin')
      }, 800)
    } else {
      showNotification('error', data.message || 'Login failed')
    }
  } catch (error: any) {
    showNotification('error', error?.data?.message || 'An error occurred. Please try again.')
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-[#0d1117] text-[#c9d1d9] font-sans px-4 sm:px-6 lg:px-8">
    <div class="w-full max-w-md p-6 sm:p-8 space-y-8 bg-[#161b22] border border-[#30363d] rounded-lg shadow-xl">
      <div class="text-center">
        <h2 class="mt-6 text-2xl sm:text-3xl font-bold tracking-tight">ระบบจัดการ Workflow</h2>
        <p class="mt-2 text-xs sm:text-sm text-[#8b949e]">
          กรุณาใส่ชื่อผู้ใช้และรหัสผ่าน
        </p>
      </div>

      <form class="mt-8 space-y-6" @submit.prevent="handleSubmit">
        <div class="space-y-4 rounded-md shadow-sm">
          <div>
            <label for="username" class="sr-only">ไอดี</label>
            <input
              id="username"
              v-model="username"
              name="username"
              type="text"
              required
              class="relative block w-full rounded-md border-0 bg-[#0d1117] py-2.5 px-3 ring-1 ring-inset ring-[#30363d] placeholder:text-[#8b949e] focus:ring-2 focus:ring-inset focus:ring-[#58a6ff] sm:text-sm sm:leading-6 text-[#c9d1d9]"
              placeholder="ไอดี"
            >
          </div>
          <div>
            <label for="password" class="sr-only">รหัสผ่าน</label>
            <input
              id="password"
              v-model="password"
              name="password"
              type="password"
              required
              class="relative block w-full rounded-md border-0 bg-[#0d1117] py-2.5 px-3 ring-1 ring-inset ring-[#30363d] placeholder:text-[#8b949e] focus:ring-2 focus:ring-inset focus:ring-[#58a6ff] sm:text-sm sm:leading-6 text-[#c9d1d9]"
              placeholder="รหัสผ่าน"
            >
          </div>
        </div>

        <div>
          <button
            type="submit"
            :disabled="isLoading"
            :class="`group relative flex w-full justify-center rounded-md px-3 py-2.5 text-sm font-semibold text-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#238636] transition-all
              ${isLoading ? 'bg-[#238636]/50 cursor-not-allowed' : 'bg-[#238636] hover:bg-[#2ea043]'}`"
          >
            <span v-if="isLoading" class="flex items-center gap-2">
              <svg class="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              กำลังเข้าสู่ระบบ...
            </span>
            <span v-else>เข้าสู่ระบบ</span>
          </button>
        </div>
      </form>
    </div>

    <Notification
      v-if="notification.show"
      :type="notification.type"
      :message="notification.message"
      @close="notification.show = false"
    />
  </div>
</template>
