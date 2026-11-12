// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/tailwindcss'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  tailwindcss: {
    cssPath: '~/assets/css/main.css'
  },
  runtimeConfig: {
    adminUsername: '',
    adminPassword: '',
    sessionSecret: 'default-secret-change-this',
    h256Key: '',
    n8nBaseUrl: '',
    n8nWebhookUrl: '',
    getDocs: '',
    getDocsContents: '',
    getPdf: '',
    deleteDocs: '',
    ragUrl: '',
    logsUrl: '',
    chatLogsUrl: ''
  }
})
