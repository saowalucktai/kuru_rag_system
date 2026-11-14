<script setup lang="ts">
interface NotificationState {
  show: boolean
  type: 'success' | 'error' | 'info'
  message: string
}

interface ActivityLog {
  id: string
  action: 'upload' | 'prompt_update' | 'unknown'
  typeLabel: string
  details: string
  timestamp: number
  status: 'success' | 'error' | 'info'
  rawAction?: string
  meta?: {
    size?: string | number
    count?: number
    filenames?: string[]
    sizes?: string[]
  }
}

type EndpointCheckStatus = 'success' | 'error' | 'skipped'

interface EndpointCheckResult {
  key: string
  label: string
  status: EndpointCheckStatus
  detail: string
  httpStatus?: number
}

interface StoredFileItem {
  name: string
  addedOn: number | null
}

type LogRecord = Record<string, unknown>

const LOG_COLLECTION_KEYS = [
  'logs', 'data', 'items', 'result', 'records', 'entries', 'history',
  'payload', 'rows', 'list', 'response', 'body', 'results'
]
const LOG_ITEM_KEYS = [
  'id', '_id', 'uuid', 'action', 'rawAction', 'type', 'typeLabel', 'event', 'name', 'operation', 'kind',
  'category', 'details', 'message', 'description', 'summary', 'text', 'content',
  'prompt', 'filename', 'filenames', 'size', 'sizes', 'createdAt', 'created_at',
  'timestamp', 'time', 'date', 'status', 'level', 'state', 'result', 'outcome'
]

const isRecord = (value: unknown): value is LogRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const toStringValue = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map(toStringValue).filter(Boolean).join(', ')
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value instanceof Date) return value.toISOString()
  return ''
}

const isNullLike = (value: string): boolean => {
  const normalized = value.trim().toLowerCase()
  return !normalized || normalized === 'null' || normalized === 'undefined'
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

const normalizeStatus = (value: unknown): ActivityLog['status'] => {
  const statusRaw = toStringValue(value).trim()
  if (!statusRaw) return 'success'
  const status = statusRaw.toLowerCase()
  if (status.includes('success') || status.includes('ok') || status.includes('done') || status.includes('completed')) return 'success'
  if (status.includes('error') || status.includes('fail') || status.includes('failed') || status.includes('failure')) return 'error'
  return 'info'
}

const looksLikeLogItem = (value: LogRecord): boolean => LOG_ITEM_KEYS.some((key) => key in value)

const extractLogRecords = (value: unknown): LogRecord[] => {
  if (Array.isArray(value)) {
    return value.flatMap(extractLogRecords).filter(isRecord)
  }
  if (!isRecord(value)) return []

  for (const key of LOG_COLLECTION_KEYS) {
    const nestedValue = value[key]
    if (Array.isArray(nestedValue)) {
      const nestedRecords = nestedValue.flatMap(extractLogRecords).filter(isRecord)
      if (nestedRecords.length > 0) return nestedRecords
    }
  }

  const values = Object.values(value)
  const recordValues = values.filter(isRecord)

  if (recordValues.length > 0 && recordValues.length === values.length) {
    return recordValues.flatMap(extractLogRecords).filter(isRecord)
  }

  return looksLikeLogItem(value) ? [value] : []
}

const buildActivityLog = (item: LogRecord): ActivityLog => {
  // API responses may contain original n8n records or already-normalized ActivityLog records.
  const rawType = toStringValue(
    item.type ?? item.typeLabel ?? item.event ?? item.name ?? item.operation ?? item.kind ?? item.category
  ).trim()
  const originalAction = toStringValue(item.action)
  const typeKey = rawType.toLowerCase().replace(/[\s-]+/g, '_')
  const actionKey = originalAction.trim().toLowerCase().replace(/[\s-]+/g, '_')
  const meta = isRecord(item.meta) ? item.meta : null

  // Classify using the event *type*, not the body of the prompt.
  // A prompt can itself contain words like "upload", "file", and "doc".
  let action: ActivityLog['action'] = 'unknown'
  if (
    typeKey === 'update_prompt' || typeKey === 'prompt_update' ||
    actionKey === 'prompt_update' || actionKey === 'update_prompt' ||
    typeKey.includes('prompt')
  ) {
    action = 'prompt_update'
  } else if (
    typeKey === 'upload_file' || typeKey === 'file_upload' ||
    actionKey === 'upload' || actionKey === 'upload_file' || actionKey === 'file_upload' ||
    typeKey.includes('upload') || typeKey === 'file' || typeKey === 'document'
  ) {
    action = 'upload'
  }

  const rawFilename = toStringValue(
    item.filename ?? item.filenames ?? item.file ?? item.files ?? item.document ?? item.documents ?? meta?.filenames
  )
  const rawSize = toStringValue(
    item.size ?? item.sizes ?? item.fileSize ?? item.fileSizes ?? meta?.sizes ?? meta?.size
  )
  const filenames = rawFilename.split(',').map((v) => v.trim()).filter((v) => !isNullLike(v))
  const sizes = rawSize.split(',').map((v) => v.trim()).filter((v) => !isNullLike(v))
  const count = filenames.length || (Array.isArray(meta?.filenames) ? meta.filenames.length : 0)

  // Fallback for untyped legacy uploads that still have a filename.
  if (action === 'unknown' && filenames.length > 0) action = 'upload'

  const detailsSource = toStringValue(
    item.details ?? item.message ?? item.description ?? item.summary ?? item.text ?? item.content
  )

  // In raw n8n logs the prompt is stored in "action".
  // In normalized API responses "action" is instead "prompt_update",
  // and the full text is in "rawAction", "prompt", or "details".
  const promptText = [
    item.rawAction, item.prompt, item.details, item.message,
    item.description, item.summary, item.text, item.content,
    originalAction
  ]
    .map(toStringValue)
    .find((v) => !isNullLike(v) && !['prompt_update', 'update_prompt'].includes(v.trim().toLowerCase())) || ''

  let details = detailsSource
  if (action === 'upload') {
    if (filenames.length > 1) {
      details = `ไฟล์ (${filenames.length} รายการ): ${filenames.join(', ')}`
    } else if (filenames.length === 1) {
      details = `ไฟล์: ${filenames[0]}${sizes[0] ? ` (${sizes[0]})` : ''}`
    } else {
      details = detailsSource || 'อัปโหลดไฟล์'
    }
  } else if (action === 'prompt_update') {
    details = promptText || 'อัปเดต System Prompt'
  } else {
    details = detailsSource || (!isNullLike(originalAction) ? originalAction : '') || 'ไม่ระบุรายละเอียด'
  }

  const timestampSource = item.createdAt ?? item.created_at ?? item.timestamp ?? item.time ?? item.date ?? item.created ?? item.updatedAt
  const parsedTimestamp = toTimestamp(timestampSource)
  const statusSource = item.status ?? item.level ?? item.state ?? item.result ?? item.outcome

  return {
    id: toStringValue(item.id ?? item._id ?? item.uuid ?? crypto.randomUUID()),
    action,
    typeLabel: rawType || (action === 'upload' ? 'Upload File' : action === 'prompt_update' ? 'Update Prompt' : 'Unknown'),
    details,
    rawAction: action === 'prompt_update' ? promptText : (isNullLike(originalAction) ? '' : originalAction),
    timestamp: parsedTimestamp ?? 0,
    status: statusSource == null && action === 'prompt_update' ? 'info' : normalizeStatus(statusSource),
    meta: {
      size: count === 1 ? sizes[0] : rawSize,
      count,
      filenames,
      sizes,
      ...((meta || {}) as object)
    }
  }
}

const extractStoredFiles = (data: unknown): StoredFileItem[] => {
  const result: StoredFileItem[] = []

  const appendFromValue = (value: unknown) => {
    if (typeof value === 'string') {
      const name = value.trim()
      if (name) result.push({ name, addedOn: null })
      return
    }

    if (!isRecord(value)) return

    if (Array.isArray(value.all_docs)) {
      for (const doc of value.all_docs) {
        if (typeof doc === 'string' && doc.trim()) {
          result.push({ name: doc.trim(), addedOn: null })
        }
      }
      return
    }

    const name = toStringValue(value.name ?? value.filename ?? value.file ?? value.document).trim()
    if (!name) return

    const addedOnSource = value.added_on ?? value.addedOn ?? value.created_at ?? value.createdAt ?? value.timestamp
    result.push({ name, addedOn: toTimestamp(addedOnSource) })
  }

  if (Array.isArray(data)) {
    for (const item of data) {
      if (Array.isArray(item)) {
        for (const nestedItem of item) appendFromValue(nestedItem)
      } else {
        appendFromValue(item)
      }
    }
  } else {
    appendFromValue(data)
  }

  const mergedByName = new Map<string, StoredFileItem>()
  for (const item of result) {
    const existing = mergedByName.get(item.name)
    if (!existing || (existing.addedOn === null && item.addedOn !== null)) {
      mergedByName.set(item.name, item)
    }
  }

  return Array.from(mergedByName.values())
}

const hasApiLevelError = (payload: unknown): boolean => {
  if (!isRecord(payload)) return false
  const error = payload.error
  if (typeof error === 'string' && error.trim()) return true
  if (payload.success === false) return true
  const statusText = toStringValue(payload.status).toLowerCase()
  if (statusText.includes('error') || statusText.includes('fail')) return true
  return false
}

const extractApiErrorText = (payload: unknown): string => {
  if (!isRecord(payload)) return ''
  const message = toStringValue(payload.message)
  const error = toStringValue(payload.error)
  return error || message
}

// ── State ────────────────────────────────────────────────────────────────
const files = ref<File[]>([])
const status = ref<'idle' | 'uploading' | 'success' | 'error'>('idle')
const isDragging = ref(false)

const logs = ref<ActivityLog[]>([])
const isLogModalOpen = ref(false)
const viewingLogId = ref<string | null>(null)
const detailContent = ref('')
const isFetchingLogs = ref(false)

const ragPrompt = ref('')
const ragStatus = ref<'idle' | 'sending' | 'success' | 'error'>('idle')
const isLoadingPrompt = ref(true)
const promptConnectionStatus = ref<'checking' | 'ready' | 'error'>('checking')

const notification = ref<NotificationState>({ show: false, type: 'info', message: '' })

const storedFiles = ref<StoredFileItem[]>([])
const isLoadingStored = ref(false)
const isStoredFilesModalOpen = ref(false)
const viewingFileContent = ref<string | null>(null)
const viewingPdfUrl = ref<string | null>(null)
const isFetchingFileContent = ref(false)
const isFetchingPdf = ref(false)
const selectedFilename = ref<string | null>(null)
const deletingFilename = ref<string | null>(null)
const isDeleteConfirmOpen = ref(false)
const fileToDelete = ref<string | null>(null)
const endpointChecks = ref<EndpointCheckResult[]>([])
const isCheckingEndpoints = ref(false)
const lastEndpointCheckAt = ref<number | null>(null)

const readResponseSafe = async (response: Response): Promise<unknown> => {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

const checkAdminApiReadiness = async () => {
  isCheckingEndpoints.value = true
  const results: EndpointCheckResult[] = []

  let probeFilename = ''

  try {
    const storeResponse = await fetch('/api/store', { cache: 'no-store' })
    const storeData = await readResponseSafe(storeResponse)
    const storeHealthy = storeResponse.ok && !hasApiLevelError(storeData)
    const storeError = extractApiErrorText(storeData)

    if (storeHealthy) {
      const parsedFiles = extractStoredFiles(storeData)
      probeFilename = parsedFiles[0]?.name || ''
      results.push({ key: 'store', label: '/api/store', status: 'success', detail: `เชื่อมต่อสำเร็จ (${parsedFiles.length} ไฟล์)`, httpStatus: storeResponse.status })
    } else {
      results.push({ key: 'store', label: '/api/store', status: 'error', detail: storeError || 'เรียกดูรายการไฟล์ไม่สำเร็จ', httpStatus: storeResponse.status })
    }
  } catch (error) {
    results.push({ key: 'store', label: '/api/store', status: 'error', detail: error instanceof Error ? error.message : 'เชื่อมต่อไม่ได้' })
  }

  try {
    const logsResponse = await fetch('/api/logs', { cache: 'no-store' })
    const logsData = await readResponseSafe(logsResponse)
    const logsHealthy = logsResponse.ok && !hasApiLevelError(logsData)
    const logsError = extractApiErrorText(logsData)

    results.push({
      key: 'logs', label: '/api/logs', status: logsHealthy ? 'success' : 'error',
      detail: logsHealthy ? 'ดึงประวัติได้' : (logsError || 'ดึงประวัติไม่สำเร็จ'), httpStatus: logsResponse.status
    })
  } catch (error) {
    results.push({ key: 'logs', label: '/api/logs', status: 'error', detail: error instanceof Error ? error.message : 'เชื่อมต่อไม่ได้' })
  }

  try {
    const ragResponse = await fetch('/api/rag', { cache: 'no-store' })
    const ragData = await readResponseSafe(ragResponse)
    const ragHealthy = ragResponse.ok && !hasApiLevelError(ragData)
    const ragError = extractApiErrorText(ragData)

    results.push({
      key: 'rag', label: '/api/rag', status: ragHealthy ? 'success' : 'error',
      detail: ragHealthy ? 'โหลด Prompt ได้' : (ragError || 'โหลด Prompt ไม่สำเร็จ'), httpStatus: ragResponse.status
    })
  } catch (error) {
    results.push({ key: 'rag', label: '/api/rag', status: 'error', detail: error instanceof Error ? error.message : 'เชื่อมต่อไม่ได้' })
  }

  if (probeFilename) {
    try {
      const fileContentResponse = await fetch('/api/file-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: probeFilename })
      })
      const fileContentData = await readResponseSafe(fileContentResponse)
      const content = isRecord(fileContentData) ? toStringValue(fileContentData.content) : ''
      const fileContentHealthy = fileContentResponse.ok && !hasApiLevelError(fileContentData) && !isNullLike(content)
      const fileContentError = extractApiErrorText(fileContentData)

      results.push({
        key: 'file-content', label: '/api/file-content', status: fileContentHealthy ? 'success' : 'error',
        detail: fileContentHealthy ? `อ่านเนื้อหาไฟล์ ${probeFilename} ได้` : (fileContentError || `อ่านไฟล์ ${probeFilename} ไม่สำเร็จ`),
        httpStatus: fileContentResponse.status
      })
    } catch (error) {
      results.push({ key: 'file-content', label: '/api/file-content', status: 'error', detail: error instanceof Error ? error.message : 'เชื่อมต่อไม่ได้' })
    }

    try {
      const getPdfResponse = await fetch('/api/get-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file: probeFilename })
      })
      const getPdfData = await readResponseSafe(getPdfResponse)
      const hasPublicUrl = isRecord(getPdfData) && typeof getPdfData.publicUrl === 'string' && !!getPdfData.publicUrl

      results.push({
        key: 'get-pdf', label: '/api/get-pdf', status: getPdfResponse.ok && hasPublicUrl ? 'success' : 'error',
        detail: getPdfResponse.ok && hasPublicUrl ? `ดึงลิงก์ PDF ของ ${probeFilename} ได้` : `ดึงลิงก์ PDF ของ ${probeFilename} ไม่สำเร็จ`,
        httpStatus: getPdfResponse.status
      })
    } catch (error) {
      results.push({ key: 'get-pdf', label: '/api/get-pdf', status: 'error', detail: error instanceof Error ? error.message : 'เชื่อมต่อไม่ได้' })
    }
  } else {
    results.push({ key: 'file-content', label: '/api/file-content', status: 'skipped', detail: 'ข้ามการทดสอบ (ยังไม่มีไฟล์ในระบบ)' })
    results.push({ key: 'get-pdf', label: '/api/get-pdf', status: 'skipped', detail: 'ข้ามการทดสอบ (ยังไม่มีไฟล์ในระบบ)' })
  }

  results.push({ key: 'upload', label: '/api/upload', status: 'skipped', detail: 'ให้ทดสอบโดยอัปโหลดไฟล์จริงจากฟอร์มด้านซ้าย' })
  results.push({ key: 'delete-doc', label: '/api/delete-doc', status: 'skipped', detail: 'ให้ทดสอบจากปุ่มลบในหน้ารายการไฟล์ (มีผลลบจริง)' })

  endpointChecks.value = results
  lastEndpointCheckAt.value = Date.now()
  isCheckingEndpoints.value = false
}

const fetchLogs = async () => {
  isFetchingLogs.value = true
  try {
    const response = await fetch('/api/logs', { cache: 'no-store' })
    if (response.ok) {
      const data = await response.json()
      const logsArray = extractLogRecords(data)
      const mappedLogs: ActivityLog[] = logsArray.map(buildActivityLog)
      mappedLogs.sort((a, b) => b.timestamp - a.timestamp)
      logs.value = mappedLogs
    }
  } catch (error) {
    console.error('Failed to fetch logs:', error)
  } finally {
    isFetchingLogs.value = false
  }
}

const fetchLogDetail = async (log: ActivityLog) => {
  viewingLogId.value = log.id
  const promptContent = !isNullLike(log.rawAction || '') ? (log.rawAction || '') : (log.details || 'ไม่พบรายละเอียด Prompt')
  detailContent.value = promptContent
}

const loadInitialPrompt = async () => {
  try {
    isLoadingPrompt.value = true
    promptConnectionStatus.value = 'checking'
    const response = await fetch('/api/rag')
    const data = await response.json().catch(() => null)
    const healthy = response.ok && !hasApiLevelError(data)

    if (healthy && data && typeof data === 'object') {
      if (data.prompt) {
        ragPrompt.value = data.prompt
      } else if (data.message) {
        ragPrompt.value = data.message
      }
      promptConnectionStatus.value = 'ready'
    } else {
      promptConnectionStatus.value = 'error'
    }
  } catch (error) {
    console.error('Failed to load initial prompt:', error)
    promptConnectionStatus.value = 'error'
  } finally {
    isLoadingPrompt.value = false
  }
}

const fetchStoredFiles = async () => {
  isLoadingStored.value = true
  try {
    const response = await fetch('/api/store')
    if (response.ok) {
      const data = await response.json()
      storedFiles.value = extractStoredFiles(data)
    }
  } catch (error) {
    console.error('Failed to fetch stored files:', error)
  } finally {
    isLoadingStored.value = false
  }
}

const showNotification = (type: NotificationState['type'], message: string) => {
  notification.value = { show: true, type, message }
}

const fetchFileContent = async (filename: string) => {
  selectedFilename.value = filename
  viewingPdfUrl.value = null
  isFetchingPdf.value = false
  isFetchingFileContent.value = true
  viewingFileContent.value = null
  try {
    const response = await fetch('/api/file-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename })
    })
    if (response.ok) {
      const data = await response.json()
      viewingFileContent.value = data.content
    } else {
      showNotification('error', 'ไม่สามารถดึงข้อมูลไฟล์ได้')
    }
  } catch (error) {
    console.error('Failed to fetch file content:', error)
    showNotification('error', 'เกิดข้อผิดพลาดในการเชื่อมต่อ')
  } finally {
    isFetchingFileContent.value = false
  }
}

const fetchPdfFile = async (filename: string) => {
  selectedFilename.value = filename
  isFetchingFileContent.value = false
  viewingFileContent.value = null
  isFetchingPdf.value = true
  viewingPdfUrl.value = null

  try {
    const response = await fetch('/api/get-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: filename })
    })
    const data = await response.json().catch(() => null)

    if (!response.ok) {
      const errorMessage = data && typeof data === 'object' && 'error' in data ? String(data.error) : 'ไม่สามารถดึงลิงก์ PDF ได้'
      showNotification('error', errorMessage)
      return
    }

    const publicUrl = data && typeof data === 'object' && 'publicUrl' in data ? String(data.publicUrl || '') : ''

    if (!publicUrl) {
      showNotification('error', 'ไม่พบลิงก์ PDF จากระบบ')
      return
    }

    viewingPdfUrl.value = publicUrl
  } catch (error) {
    console.error('Failed to fetch PDF URL:', error)
    showNotification('error', 'เกิดข้อผิดพลาดในการเชื่อมต่อ')
  } finally {
    isFetchingPdf.value = false
  }
}

const handleDeleteDoc = async (filename: string) => {
  deletingFilename.value = filename
  showNotification('info', `กำลังลบไฟล์ ${filename}...`)

  try {
    const response = await fetch('/api/delete-doc', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename })
    })

    if (response.ok) {
      const data = await response.json()
      if (data.status === 'success') {
        showNotification('success', 'ลบไฟล์สำเร็จแล้ว! กำลังรีโหลดหน้าเว็บ...')
        setTimeout(() => {
          window.location.reload()
        }, 1000)
      } else {
        showNotification('error', data.message || 'ลบไฟล์ไม่สำเร็จ (ไม่ได้รับสถานะยืนยัน)')
        deletingFilename.value = null
      }
    } else {
      const errorData = await response.json().catch(() => ({}))
      showNotification('error', errorData.error || 'ลบไฟล์ไม่สำเร็จ')
      deletingFilename.value = null
    }
  } catch (error) {
    console.error('Failed to delete file:', error)
    showNotification('error', 'เกิดข้อผิดพลาดในการเชื่อมต่อ')
    deletingFilename.value = null
  } finally {
    if (deletingFilename.value === null) {
      isDeleteConfirmOpen.value = false
      fileToDelete.value = null
    }
  }
}

const confirmDelete = (filename: string) => {
  fileToDelete.value = filename
  isDeleteConfirmOpen.value = true
}

const formatTime = (timestamp: number) => {
  if (!timestamp || Number.isNaN(timestamp)) return 'ไม่ระบุเวลา'
  return new Date(timestamp).toLocaleString('th-TH', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })
}

const handleFileChange = (e: Event) => {
  const target = e.target as HTMLInputElement
  if (target.files && target.files.length > 0) {
    processFiles(Array.from(target.files))
    target.value = ''
  }
}

const processFiles = (newFiles: File[]) => {
  const pdfFiles = newFiles.filter((file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))

  if (pdfFiles.length < newFiles.length) {
    showNotification('error', 'รองรับเฉพาะไฟล์ PDF เท่านั้น')
  }

  if (pdfFiles.length > 0) {
    const updatedFiles = [...files.value, ...pdfFiles]
    files.value = updatedFiles.filter((file, index, self) =>
      index === self.findIndex((f) => f.name === file.name && f.size === file.size)
    )
    status.value = 'idle'
  }
}

const handleDragOver = (e: DragEvent) => {
  e.preventDefault()
  isDragging.value = true
}

const handleDragLeave = (e: DragEvent) => {
  e.preventDefault()
  isDragging.value = false
}

const handleDrop = (e: DragEvent) => {
  e.preventDefault()
  isDragging.value = false
  if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
    processFiles(Array.from(e.dataTransfer.files))
  }
}

const removeFile = (index: number) => {
  files.value = files.value.filter((_, i) => i !== index)
}

const handleUpload = async () => {
  if (files.value.length === 0) {
    showNotification('error', 'กรุณาเลือกไฟล์ที่จะอัปโหลด')
    return
  }

  status.value = 'uploading'
  showNotification('info', `กำลังอัปโหลด ${files.value.length} ไฟล์...`)

  const formData = new FormData()
  files.value.forEach((file) => formData.append('Upload_File', file))

  try {
    const response = await fetch('/api/upload', { method: 'POST', body: formData })

    if (response.ok) {
      let responseData: Record<string, unknown> | null = null
      try {
        responseData = await response.json() as Record<string, unknown>
      } catch {
        console.log('Response is not JSON')
      }

      status.value = 'success'

      let successMessage = 'อัปโหลดสำเร็จ!'
      if (responseData?.message) {
        successMessage = String(responseData.message)
      } else if (responseData?.status) {
        successMessage = `สถานะ: ${String(responseData.status)}`
      }

      fetchLogs()
      showNotification('success', successMessage)

      files.value = []
      const fileInput = document.getElementById('file-upload') as HTMLInputElement | null
      if (fileInput) fileInput.value = ''

      await fetchStoredFiles()
    } else {
      throw new Error(`การอัปโหลดล้มเหลว Status: ${response.status}`)
    }
  } catch (error) {
    console.error('Upload error:', error)
    status.value = 'error'
    const errorMessage = error instanceof Error ? error.message : 'เกิดข้อผิดพลาด'
    fetchLogs()
    showNotification('error', errorMessage)
  }
}

const handleSendPrompt = async () => {
  if (!ragPrompt.value.trim()) {
    ragStatus.value = 'error'
    showNotification('error', 'กรุณากรอก prompt')
    return
  }

  ragStatus.value = 'sending'
  showNotification('info', 'กำลังส่ง prompt...')

  try {
    const response = await fetch('/api/rag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: ragPrompt.value })
    })

    if (response.ok) {
      const responseData = await response.json()
      ragStatus.value = 'success'
      const responseMessage = responseData.success || responseData.response || responseData.message || 'ได้รับการตอบกลับจาก RAG'
      fetchLogs()
      showNotification('success', responseMessage)
    } else {
      throw new Error(`การส่ง prompt ล้มเหลว Status: ${response.status}`)
    }
  } catch (error) {
    console.error('RAG prompt error:', error)
    ragStatus.value = 'error'
    const errorMessage = error instanceof Error ? error.message : 'เกิดข้อผิดพลาด'
    fetchLogs()
    showNotification('error', errorMessage)
  }
}

const closeStoredFileDetail = () => {
  selectedFilename.value = null
  viewingFileContent.value = null
  viewingPdfUrl.value = null
}

const currentViewingLog = computed(() => logs.value.find((l) => l.id === viewingLogId.value))

onMounted(() => {
  loadInitialPrompt()
  fetchStoredFiles()
  checkAdminApiReadiness()
})
</script>

<template>
  <div class="flex flex-col lg:flex-row min-h-screen lg:h-screen bg-[#0d1117] text-[#c9d1d9] font-sans lg:overflow-hidden selection:bg-[#58a6ff] selection:text-white">
    <!-- Column 1: File Upload (Left) -->
    <aside class="w-full lg:w-[320px] flex flex-col shrink-0 border-b lg:border-b-0 lg:border-r border-[#21262d] bg-[#0d1117]/50 backdrop-blur-sm">
      <header class="h-14 flex items-center px-6 border-b border-[#21262d]">
        <div class="flex items-center gap-3 text-[#c9d1d9]">
          <div class="p-1.5 rounded-md bg-[#21262d] text-[#7d8590]">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
          </div>
          <h2 class="text-sm font-semibold tracking-wide">จัดการไฟล์</h2>
        </div>
      </header>
      <div class="flex-1 p-6 lg:overflow-y-auto scrollbar-thin scrollbar-thumb-[#30363d] scrollbar-track-transparent">
        <form class="space-y-6" @submit.prevent="handleUpload">
          <div class="relative group">
            <label
              for="file-upload"
              :class="`flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 ease-out
                ${isDragging ? 'border-[#58a6ff] bg-[#161b22] shadow-[0_0_15px_rgba(88,166,255,0.2)]' : 'border-[#30363d] hover:border-[#58a6ff] hover:bg-[#161b22] group-hover:shadow-[0_0_15px_rgba(88,166,255,0.1)]'}`"
              @dragover.prevent="handleDragOver"
              @dragleave.prevent="handleDragLeave"
              @drop.prevent="handleDrop"
            >
              <div class="flex flex-col items-center justify-center pt-5 pb-6 text-center pointer-events-none">
                <div :class="`mb-3 p-3 rounded-full transition-colors ${isDragging ? 'bg-[#1f2428] text-[#58a6ff]' : 'bg-[#161b22] group-hover:bg-[#1f2428]'}`">
                  <svg :class="`w-6 h-6 transition-colors ${isDragging ? 'text-[#58a6ff]' : 'text-[#7d8590] group-hover:text-[#58a6ff]'}`" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" /></svg>
                </div>
                <p class="text-sm text-[#c9d1d9] font-semibold">{{ isDragging ? 'วางไฟล์ที่นี่' : 'คลิกเพื่อเพิ่มไฟล์' }}</p>
                <p class="text-xs text-[#8b949e] mt-1">หรือลากไฟล์ PDF มาวางที่นี่</p>
              </div>
              <input id="file-upload" name="file-upload" type="file" class="hidden" accept=".pdf" multiple @change="handleFileChange">
            </label>
          </div>

          <div v-if="files.length > 0" class="space-y-3">
            <div class="text-xs font-semibold text-[#8b949e] uppercase tracking-wider pl-1">รายการที่เลือก ({{ files.length }})</div>
            <div class="space-y-2 max-h-[220px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-[#30363d]">
              <div v-for="(file, index) in files" :key="index" class="group flex items-center gap-3 p-3 bg-[#161b22] rounded-lg border border-[#30363d] hover:border-[#58a6ff]/50 transition-all">
                <div class="shrink-0 p-2 rounded bg-[#0d1117] text-[#58a6ff]">
                  <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clip-rule="evenodd" /></svg>
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-semibold text-[#c9d1d9] truncate">{{ file.name }}</p>
                  <p class="text-[10px] text-[#8b949e] mt-0.5">สถานะ: รออัปโหลด</p>
                </div>
                <button type="button" class="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-[#21262d] text-[#8b949e] hover:text-[#f85149] transition-all" @click="removeFile(index)">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            :disabled="status === 'uploading' || files.length === 0"
            :class="`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold shadow-md transition-all duration-200
              ${status === 'uploading' || files.length === 0
                ? 'bg-[#21262d] text-[#484f58] cursor-not-allowed border border-[#30363d]'
                : 'bg-[#238636] text-white hover:bg-[#2ea043] border border-transparent hover:shadow-lg hover:shadow-[#238636]/20 active:scale-[0.98]'}`"
          >
            <template v-if="status === 'uploading'">
              <svg class="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
              <span>กำลังอัปโหลด...</span>
            </template>
            <template v-else>
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
              <span>เริ่มการอัปโหลด</span>
            </template>
          </button>
        </form>
      </div>
    </aside>

    <!-- Column 2: Prompt Editor (Center) -->
    <main class="flex-1 flex flex-col min-w-0 bg-[#0d1117]">
      <header class="h-14 flex items-center justify-between px-6 border-b border-[#21262d]">
        <div class="flex items-center gap-3 text-[#c9d1d9]">
          <div class="p-1.5 rounded-md bg-[#21262d] text-[#7d8590]">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
          </div>
          <h2 class="text-sm font-semibold tracking-wide">แก้ไข System Prompt</h2>
        </div>
        <div class="flex items-center gap-2">
          <span :class="`flex h-2 w-2 rounded-full ${isLoadingPrompt || promptConnectionStatus === 'checking' ? 'bg-yellow-500 animate-pulse' : promptConnectionStatus === 'ready' ? 'bg-[#238636]' : 'bg-[#f85149]'}`" />
          <span class="text-xs text-[#8b949e]">
            {{ isLoadingPrompt || promptConnectionStatus === 'checking' ? 'กำลังเชื่อมต่อ...' : promptConnectionStatus === 'ready' ? 'พร้อมใช้งาน' : 'API มีปัญหา' }}
          </span>
        </div>
      </header>

      <form class="flex-1 flex flex-col min-h-[400px] lg:min-h-0 relative" @submit.prevent="handleSendPrompt">
        <div class="flex-1 p-6 flex flex-col min-h-0">
          <div class="w-full flex-1 relative group rounded-xl border border-[#30363d] bg-[#0d1117] overflow-hidden focus-within:border-[#58a6ff] focus-within:ring-1 focus-within:ring-[#58a6ff]/50 transition-all">
            <textarea
              v-model="ragPrompt"
              spellcheck="false"
              :disabled="isLoadingPrompt"
              class="w-full h-full absolute inset-0 bg-[#161b22]/50 text-[#c9d1d9] p-5 font-mono text-sm leading-relaxed resize-none outline-none scrollbar-thin scrollbar-thumb-[#30363d] scrollbar-track-transparent disabled:opacity-50 placeholder-[#484f58]"
              :placeholder="isLoadingPrompt ? '// กำลังดึงข้อมูล Prompt ล่าสุด...' : '// กำหนด System Prompt ของ RAG ที่นี่...'"
            />
            <div class="absolute bottom-4 right-4 pointer-events-none px-2 py-1 rounded bg-[#0d1117]/80 text-[10px] text-[#8b949e] border border-[#30363d] z-10">
              {{ ragPrompt.length }} ตัวอักษร
            </div>
          </div>
        </div>

        <div class="h-20 border-t border-[#21262d] bg-[#0d1117] px-6 flex items-center justify-between">
          <div class="flex items-center gap-4">
            <div v-if="isLoadingPrompt" class="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1f2428] border border-[#30363d]">
              <svg class="animate-spin h-3 w-3 text-[#58a6ff]" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
              <span class="text-xs text-[#c9d1d9]">กำลังโหลดข้อมูล...</span>
            </div>
            <div v-if="ragStatus === 'sending'" class="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1f2428] border border-[#30363d]">
              <svg class="animate-spin h-3 w-3 text-[#238636]" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
              <span class="text-xs text-[#c9d1d9]">กำลังบันทึก...</span>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <button type="button" class="px-4 py-2 rounded-lg text-xs font-semibold text-[#c9d1d9] hover:bg-[#21262d] border border-transparent hover:border-[#30363d] transition-all" @click="ragPrompt = ''">
              ล้างข้อมูล
            </button>
            <button
              type="submit"
              :disabled="ragStatus === 'sending' || !ragPrompt.trim()"
              :class="`flex items-center gap-2 px-6 py-2 rounded-lg text-xs font-semibold transition-all duration-200
                ${ragStatus === 'sending' || !ragPrompt.trim() ? 'bg-[#21262d] text-[#484f58] cursor-not-allowed' : 'bg-[#238636] text-white hover:bg-[#2ea043] shadow-md hover:shadow-lg hover:shadow-[#238636]/20 active:translate-y-0.5'}`"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
              บันทึกการแก้ไข
            </button>
          </div>
        </div>
      </form>
    </main>

    <!-- Column 3: Activity Log & Tools (Right) -->
    <aside class="w-full lg:w-[300px] flex flex-col shrink-0 border-t lg:border-t-0 lg:border-l border-[#21262d] bg-[#0d1117]/50 backdrop-blur-sm">
      <header class="h-14 flex items-center px-6 border-b border-[#21262d]">
        <div class="flex items-center gap-3 text-[#c9d1d9]">
          <div class="p-1.5 rounded-md bg-[#21262d] text-[#7d8590]">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
          </div>
          <h2 class="text-sm font-semibold tracking-wide">เมนูต่างๆ</h2>
        </div>
      </header>

      <div class="flex-1 lg:overflow-y-auto p-6 lg:p-4 scrollbar-thin scrollbar-thumb-[#30363d] scrollbar-track-transparent space-y-6">
        <div class="space-y-3">
          <h3 class="text-xs font-semibold text-[#8b949e] uppercase tracking-wider px-1">เครื่องมือหลัก</h3>
          <NuxtLink
            to="/admin/overview"
            class="w-full flex items-center gap-3 p-3 rounded-lg border border-[#30363d] bg-[#238636]/10 hover:bg-[#238636]/20 border-[#238636]/30 hover:border-[#238636] transition-all group text-left"
          >
            <div class="p-2 rounded-md bg-[#238636] text-white transition-colors">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
            </div>
            <div>
              <div class="text-sm font-semibold text-[#c9d1d9] group-hover:text-[#238636] transition-colors">ประวัติการสนทนา</div>
              <div class="text-xs text-[#8b949e]">ดู Chat Logs และสถิติการตอบคำถาม</div>
            </div>
          </NuxtLink>

          <button
            class="w-full flex items-center gap-3 p-3 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#1f2428] hover:border-[#58a6ff] transition-all group text-left"
            @click="isLogModalOpen = true; fetchLogs()"
          >
            <div class="p-2 rounded-md bg-[#21262d] text-[#c9d1d9] group-hover:bg-[#58a6ff] group-hover:text-white transition-colors">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
            <div>
              <div class="text-sm font-semibold text-[#c9d1d9] group-hover:text-[#58a6ff] transition-colors">ดูประวัติการใช้งาน</div>
              <div class="text-xs text-[#8b949e]">ตรวจสอบสถานะการทำงานย้อนหลัง</div>
            </div>
          </button>

          <button
            class="w-full flex items-center gap-3 p-3 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#1f2428] hover:border-[#58a6ff] transition-all group text-left"
            @click="isStoredFilesModalOpen = true; fetchStoredFiles()"
          >
            <div class="p-2 rounded-md bg-[#21262d] text-[#c9d1d9] group-hover:bg-[#58a6ff] group-hover:text-white transition-colors">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            </div>
            <div>
              <div class="text-sm font-semibold text-[#c9d1d9] group-hover:text-[#58a6ff] transition-colors">ดูไฟล์ในระบบ</div>
              <div class="text-xs text-[#8b949e]">ตรวจสอบไฟล์ PDF ที่อัปโหลดแล้ว</div>
            </div>
          </button>
        </div>

        <div class="space-y-3">
          <div class="flex items-center justify-between px-1">
            <h3 class="text-xs font-semibold text-[#8b949e] uppercase tracking-wider">เช็คการเชื่อมต่อ API</h3>
            <button
              :disabled="isCheckingEndpoints"
              :class="`px-3 py-1 rounded-md text-[10px] font-semibold border transition-all ${isCheckingEndpoints ? 'bg-[#21262d] text-[#484f58] border-[#30363d] cursor-not-allowed' : 'bg-[#161b22] text-[#c9d1d9] border-[#30363d] hover:border-[#58a6ff] hover:text-[#58a6ff]'}`"
              @click="checkAdminApiReadiness"
            >
              {{ isCheckingEndpoints ? 'กำลังเช็ค...' : 'เช็คใหม่' }}
            </button>
          </div>

          <div class="rounded-xl border border-[#30363d] bg-[#161b22] p-3 space-y-2">
            <p v-if="endpointChecks.length === 0" class="text-xs text-[#8b949e]">ยังไม่ได้เช็คสถานะ API</p>
            <template v-else>
              <div v-for="check in endpointChecks" :key="check.key" class="rounded-lg border border-[#30363d] bg-[#0d1117] p-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[11px] font-semibold text-[#c9d1d9]">{{ check.label }}</span>
                  <span :class="`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${check.status === 'success' ? 'bg-[#238636]/10 text-[#3fb950] border-[#238636]/30' : check.status === 'error' ? 'bg-[#f85149]/10 text-[#f85149] border-[#f85149]/30' : 'bg-[#8b949e]/10 text-[#8b949e] border-[#8b949e]/30'}`">
                    {{ check.status === 'success' ? 'พร้อมใช้งาน' : check.status === 'error' ? 'มีปัญหา' : 'ข้าม' }}
                  </span>
                </div>
                <p class="mt-1 text-[10px] text-[#8b949e] leading-relaxed">
                  {{ check.detail }}{{ typeof check.httpStatus === 'number' ? ` (HTTP ${check.httpStatus})` : '' }}
                </p>
              </div>
            </template>
            <p v-if="lastEndpointCheckAt" class="text-[10px] text-[#8b949e] pt-1">
              อัปเดตล่าสุด: {{ new Date(lastEndpointCheckAt).toLocaleTimeString('th-TH') }}
            </p>
          </div>
        </div>
      </div>
    </aside>

    <!-- Log History Modal -->
    <div v-if="isLogModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div :class="`bg-[#0d1117] border border-[#30363d] rounded-xl shadow-2xl flex flex-col transition-all duration-300 overflow-hidden ${viewingLogId ? 'w-full max-w-5xl h-[92vh] md:h-[90vh]' : 'w-full max-w-2xl h-[90vh] md:h-[85vh]'}`">
        <div class="flex h-full min-h-0 flex-col md:flex-row">
          <!-- Left Pane: Log List -->
          <div :class="`${viewingLogId ? 'hidden md:flex md:w-1/3' : 'flex w-full'} flex-col border-[#30363d] md:border-r transition-all duration-300`">
            <header class="h-16 flex items-center justify-between px-4 md:px-6 border-b border-[#30363d] shrink-0">
              <h2 class="text-lg font-semibold text-[#c9d1d9] flex items-center gap-2 truncate">
                <svg class="w-5 h-5 text-[#8b949e]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                {{ viewingLogId ? 'ประวัติ' : 'ประวัติการใช้งานทั้งหมด' }}
              </h2>
              <button v-if="!viewingLogId" class="text-[#8b949e] hover:text-[#c9d1d9] transition-colors" @click="isLogModalOpen = false">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </header>

            <div class="flex-1 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-[#30363d] scrollbar-track-transparent">
              <div v-if="isFetchingLogs" class="h-full flex flex-col items-center justify-center gap-3 py-10">
                <svg class="animate-spin h-8 w-8 text-[#58a6ff]" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
                <p class="text-sm text-[#8b949e]">กำลังดึงข้อมูลประวัติ...</p>
              </div>
              <div v-else-if="logs.length === 0" class="text-center py-10 text-[#8b949e]">ไม่มีประวัติการใช้งาน</div>
              <div v-else class="space-y-4">
                <div
                  v-for="log in logs"
                  :key="log.id"
                  :class="`flex flex-col gap-2 p-4 rounded-lg bg-[#161b22] border transition-all cursor-pointer group ${viewingLogId === log.id ? 'border-[#58a6ff] ring-1 ring-[#58a6ff]/30' : 'border-[#30363d] hover:border-[#30363d]/80'}`"
                  @click="log.action === 'prompt_update' && fetchLogDetail(log)"
                >
                  <div class="flex gap-3">
                    <div class="shrink-0 pt-0.5">
                      <div :class="`p-1.5 rounded-lg ${log.action === 'upload' ? 'bg-[#238636]/10 text-[#3fb950]' : 'bg-[#1f6feb]/10 text-[#58a6ff]'}`">
                        <svg v-if="log.action === 'upload'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                        <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                      </div>
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center justify-between gap-2 overflow-hidden">
                        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-[#1f6feb]/10 text-[#58a6ff] border-[#1f6feb]/30 truncate max-w-[65%]">
                          {{ log.typeLabel }}
                        </span>
                        <span class="text-[10px] text-[#8b949e] shrink-0">{{ formatTime(log.timestamp) }}</span>
                      </div>
                      <p class="text-[11px] text-[#8b949e] line-clamp-1 mt-0.5 mb-2">{{ log.details }}</p>
                      <div class="flex items-center justify-between">
                        <div />
                        <button
                          v-if="log.action === 'prompt_update' && !viewingLogId"
                          class="text-[11px] text-[#58a6ff] hover:underline flex items-center gap-1"
                          @click.stop="fetchLogDetail(log)"
                        >
                          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                          ดูรายละเอียด
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <footer class="p-4 border-t border-[#30363d] bg-[#161b22] flex justify-end shrink-0">
              <button
                class="px-4 py-2 text-xs font-semibold text-[#c9d1d9] bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg transition-colors"
                @click="isLogModalOpen = false; viewingLogId = null"
              >
                ปิด
              </button>
            </footer>
          </div>

          <!-- Right Pane: Log Detail -->
          <div v-if="viewingLogId" class="flex-1 w-full flex flex-col bg-[#0d1117] relative">
            <header class="h-16 flex items-center justify-between px-4 md:px-6 border-b border-[#30363d] shrink-0">
              <div class="flex flex-col min-w-0">
                <h3 class="text-sm font-semibold text-[#c9d1d9] truncate">
                  {{ currentViewingLog?.action === 'prompt_update' ? 'รายละเอียด Prompt' : 'รายละเอียดอื่นๆ' }}
                </h3>
                <p class="text-[10px] text-[#8b949e]">ข้อมูลรายละเอียดจากประวัติกิจกรรม</p>
              </div>
              <button class="p-1.5 rounded-md hover:bg-[#21262d] text-[#8b949e] hover:text-[#c9d1d9] transition-all" @click="viewingLogId = null">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </header>

            <div class="flex-1 overflow-y-auto p-4 md:p-6 scrollbar-thin scrollbar-thumb-[#30363d] scrollbar-track-transparent">
              <div v-if="detailContent" class="bg-[#161b22] border border-[#30363d] rounded-xl p-4 md:p-6 relative group">
                <pre class="text-xs font-mono text-[#c9d1d9] whitespace-pre-wrap break-words leading-relaxed">{{ detailContent }}</pre>
                <button
                  class="absolute top-3 right-3 md:top-4 md:right-4 opacity-100 md:opacity-0 md:group-hover:opacity-100 p-2 rounded-lg bg-[#21262d] border border-[#30363d] text-[#8b949e] hover:text-[#58a6ff] hover:border-[#58a6ff] transition-all"
                  title="คัดลอกทั้งหมด"
                  @click="navigator.clipboard.writeText(detailContent); showNotification('success', 'คัดลอกรายละเอียดเรียบร้อยแล้ว')"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" /></svg>
                </button>
              </div>
              <div v-else class="h-full flex items-center justify-center text-[#8b949e]">ไม่พบรายละเอียด</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Stored Files Modal -->
    <div v-if="isStoredFilesModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div class="bg-[#0d1117] border border-[#30363d] rounded-xl shadow-2xl flex flex-col transition-all duration-300 overflow-hidden w-full max-w-2xl h-[70vh]">
        <header class="h-16 flex items-center justify-between px-6 border-b border-[#30363d] shrink-0">
          <h2 class="text-lg font-semibold text-[#c9d1d9] flex items-center gap-3">
            <div class="p-1.5 rounded-md bg-[#58a6ff]/10 text-[#58a6ff]">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            </div>
            {{ selectedFilename ? (viewingPdfUrl ? `ไฟล์ PDF: ${selectedFilename}` : `เนื้อหาไฟล์: ${selectedFilename}`) : 'ไฟล์ที่อัปโหลดเข้าสู่ระบบแล้ว' }}
          </h2>
          <button
            class="text-[#8b949e] hover:text-[#c9d1d9] transition-colors"
            @click="selectedFilename ? closeStoredFileDetail() : (isStoredFilesModalOpen = false)"
          >
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </header>

        <div class="flex-1 overflow-y-auto p-6 scrollbar-thin scrollbar-thumb-[#30363d] scrollbar-track-transparent">
          <div v-if="selectedFilename" class="h-full flex flex-col">
            <div v-if="isFetchingFileContent || isFetchingPdf" class="flex-1 flex flex-col items-center justify-center gap-3">
              <svg class="animate-spin h-8 w-8 text-[#58a6ff]" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
              <p class="text-sm text-[#8b949e]">{{ isFetchingPdf ? 'กำลังดึงไฟล์ PDF...' : 'กำลังดึงเนื้อหาไฟล์...' }}</p>
            </div>
            <div v-else-if="viewingPdfUrl" class="bg-[#161b22] border border-[#30363d] rounded-xl h-full overflow-hidden">
              <iframe :src="viewingPdfUrl" :title="selectedFilename || 'PDF Viewer'" class="w-full h-full" />
            </div>
            <div v-else class="bg-[#161b22] border border-[#30363d] rounded-xl p-6 relative group h-full overflow-y-auto">
              <pre class="text-xs font-mono text-[#c9d1d9] whitespace-pre-wrap leading-relaxed">{{ viewingFileContent }}</pre>
              <button
                class="absolute top-4 right-4 opacity-0 group-hover:opacity-100 p-2 rounded-lg bg-[#21262d] border border-[#30363d] text-[#8b949e] hover:text-[#58a6ff] hover:border-[#58a6ff] transition-all"
                title="คัดลอกเนื้อหา"
                @click="viewingFileContent && (navigator.clipboard.writeText(viewingFileContent), showNotification('success', 'คัดลอกเนื้อหาเรียบร้อยแล้ว'))"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" /></svg>
              </button>
            </div>
          </div>
          <div v-else-if="isLoadingStored" class="h-full flex flex-col items-center justify-center gap-3">
            <svg class="animate-spin h-8 w-8 text-[#58a6ff]" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
            <p class="text-sm text-[#8b949e]">กำลังดึงข้อมูลไฟล์ล่าสุด...</p>
          </div>
          <div v-else-if="storedFiles.length === 0" class="h-full flex flex-col items-center justify-center text-[#8b949e] py-20 pointer-events-none">
            <svg class="w-16 h-16 mb-4 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            <p>ยังไม่มีไฟล์ที่อัปโหลดเข้าสู่ระบบ</p>
          </div>
          <div v-else class="grid grid-cols-1 gap-4">
            <div v-for="(storedFile, idx) in storedFiles" :key="idx" class="group flex items-center gap-4 p-4 bg-[#161b22] rounded-xl border border-[#30363d] hover:border-[#58a6ff] transition-all shadow-sm">
              <div class="shrink-0 p-2.5 rounded-lg bg-[#0d1117] text-[#58a6ff] group-hover:bg-[#58a6ff]/10 transition-colors">
                <svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clip-rule="evenodd" /></svg>
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-xs font-semibold text-[#c9d1d9] truncate" :title="storedFile.name">{{ storedFile.name }}</p>
                <p class="text-[10px] text-[#8b949e] mt-1">เพิ่มเมื่อ: {{ formatTime(storedFile.addedOn ?? 0) }}</p>
                <p class="text-[10px] text-[#8b949e] mt-1">ประเภท: PDF Document</p>
              </div>
              <div class="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                <button class="px-3 py-1.5 rounded-lg bg-[#21262d] text-[10px] font-semibold text-[#c9d1d9] hover:bg-[#58a6ff] hover:text-white transition-all shadow-sm" @click="fetchFileContent(storedFile.name)">
                  ดูเนื้อหา
                </button>
                <button class="px-3 py-1.5 rounded-lg bg-[#21262d] text-[10px] font-semibold text-[#c9d1d9] hover:bg-[#1f6feb] hover:text-white transition-all shadow-sm" @click="fetchPdfFile(storedFile.name)">
                  PDF
                </button>
                <button
                  :disabled="deletingFilename === storedFile.name"
                  :class="`p-1.5 rounded-lg bg-[#21262d] text-[#8b949e] hover:text-white transition-all shadow-sm ${deletingFilename === storedFile.name ? 'opacity-50 cursor-not-allowed' : 'hover:bg-[#f85149]'}`"
                  title="ลบเอกสาร"
                  @click="confirmDelete(storedFile.name)"
                >
                  <svg v-if="deletingFilename === storedFile.name" class="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
                  <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        <footer class="p-4 border-t border-[#30363d] bg-[#161b22] px-6">
          <div class="flex items-center justify-between">
            <span class="text-xs text-[#8b949e]">{{ selectedFilename ? 'กำลังดูเนื้อหาไฟล์' : `ทั้งหมด ${storedFiles.length} รายการ` }}</span>
            <div class="flex gap-2">
              <button
                v-if="selectedFilename"
                class="px-6 py-2 text-xs font-semibold text-[#c9d1d9] bg-[#21262d] hover:bg-[#30363d] border border-[#30363d] rounded-lg transition-all"
                @click="closeStoredFileDetail"
              >
                กลับไปที่รายการ
              </button>
              <button
                class="px-6 py-2 text-xs font-semibold text-white bg-[#58a6ff] hover:bg-[#388bfd] rounded-lg transition-all shadow-md active:scale-95"
                @click="selectedFilename ? closeStoredFileDetail() : (isStoredFilesModalOpen = false)"
              >
                ตกลง
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>

    <Notification
      v-if="notification.show"
      :type="notification.type"
      :message="notification.message"
      @close="notification.show = false"
    />

    <!-- Delete Confirmation Modal -->
    <div v-if="isDeleteConfirmOpen" class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div class="bg-[#0d1117] border border-[#30363d] rounded-2xl shadow-2xl flex flex-col overflow-hidden w-full max-w-md">
        <div class="p-8 flex flex-col items-center text-center">
          <div class="mb-6 p-4 rounded-full bg-[#f85149]/10 text-[#f85149]">
            <svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <h3 class="text-xl font-bold text-[#c9d1d9] mb-4">ยืนยันการลบเอกสาร</h3>
          <div class="w-full space-y-4">
            <p class="text-sm text-[#8b949e]">คุณต้องการลบไฟล์นี้ใช่หรือไม่?</p>
            <div class="p-4 rounded-xl bg-[#161b22] border border-[#30363d] w-full shadow-inner">
              <p class="text-xs font-mono font-semibold text-[#58a6ff] break-all leading-normal">{{ fileToDelete }}</p>
            </div>
            <p class="text-[11px] text-[#f85149]/90 font-medium">
              <span class="inline-block mr-1">⚠️</span>
              การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </p>
          </div>
        </div>
        <div class="flex bg-[#161b22]/50 border-t border-[#30363d] p-4 gap-3">
          <button
            class="flex-1 px-4 py-3 text-sm font-semibold text-[#c9d1d9] bg-[#21262d] hover:bg-[#30363d] rounded-xl transition-all border border-[#30363d]"
            @click="isDeleteConfirmOpen = false; fileToDelete = null"
          >
            ยกเลิก
          </button>
          <button
            :disabled="!!deletingFilename"
            :class="`flex-1 px-4 py-3 text-sm font-bold text-white bg-[#da3633] hover:bg-[#f85149] rounded-xl transition-all shadow-lg shadow-[#da3633]/20 flex items-center justify-center gap-2 ${deletingFilename ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`"
            @click="fileToDelete && handleDeleteDoc(fileToDelete)"
          >
            <template v-if="deletingFilename">
              <svg class="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
              <span>กำลังลบ...</span>
            </template>
            <span v-else>ลบไฟล์</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
