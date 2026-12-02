import { computed } from 'vue'
import type {
  AttachmentDownloadResponse,
  Challenge,
  ChallengeAttachment,
  ChallengeCatalogFilter,
  ChallengeCatalogResponse,
  ChallengeClosePayload,
  ChallengeCreatePayload,
  ChallengeUpdatePayload,
  PaginatedResponse,
  PublicChallengeDetail,
} from '~/types/challenge'
import { extractApiErrorMessage } from '~/utils/errors'

type PublicAttachmentResponse = Omit<ChallengeAttachment, 'challenge_id'> & {
  challenge_id?: string
  download_url: string
}

type PublicChallengeDetailResponse = Omit<
  PublicChallengeDetail, 'attachments' | 'required_skills' | 'knowledge_areas'
> & {
  attachments?: PublicAttachmentResponse[] | null
  required_skills?: string[] | null
  knowledge_areas?: string[] | null
}

export function useChallenges() {
  const { apiFetch } = useApi()

  // Reactive state shared across challenge pages and components
  const challenges = useState<Challenge[]>('challenges_list', () => [])
  const currentChallenge = useState<Challenge | null>('challenges_current', () => null)
  const pagination = useState<PaginatedResponse<Challenge> | null>('challenges_pagination', () => null)
  const loading = useState<boolean>('challenges_loading', () => false)
  const error = useState<string | null>('challenges_error', () => null)
  const latestPublicDetailRequest = useState<number>('challenges_public_detail_request', () => 0)
  const catalog = useState<ChallengeCatalogResponse | null>('challenges_catalog', () => null)
  const catalogLoading = useState('challenges_catalog_loading', () => false)
  const catalogError = useState<string | null>('challenges_catalog_error', () => null)
  const catalogRequest = useState('challenges_catalog_request', () => 0)

  // Computed state helpers
  const hasChallenges = computed(() => challenges.value.length > 0)
  const totalChallenges = computed(() => pagination.value?.total || challenges.value.length)
  const activeChallenges = computed(() => challenges.value.filter(c => c.status === 'OPEN'))
  const draftChallenges = computed(() => challenges.value.filter(c => c.status === 'DRAFT'))
  const closedChallenges = computed(() => challenges.value.filter(c => c.status === 'CLOSED'))

  /**
   * Clear error state
   */
  function clearError() {
    error.value = null
  }

  /**
   * Reset currently active challenge
   */
  function clearCurrentChallenge() {
    currentChallenge.value = null
  }

  /**
   * Invalidate cached public catalog listings so next read re-fetches fresh state
   */
  function invalidateCatalog() {
    catalog.value = null
    catalogError.value = null
  }

  /**
   * Create a new challenge (HU-06)
   */
  async function createChallenge(payload: ChallengeCreatePayload): Promise<Challenge> {
    loading.value = true
    error.value = null
    try {
      const response = await apiFetch<Challenge>('/challenges/', {
        method: 'POST',
        retry: 0,
        body: payload,
      })
      currentChallenge.value = response
      challenges.value.unshift(response)
      if (response.status === 'OPEN') {
        invalidateCatalog()
      }
      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo crear el desafío.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Publish a draft challenge to the public catalog (HU-08)
   */
  async function publishChallenge(id: string): Promise<Challenge> {
    loading.value = true
    error.value = null
    try {
      const response = await apiFetch<Challenge>(`/challenges/${encodeURIComponent(id)}/publish`, {
        method: 'POST',
        retry: 0,
      })
      currentChallenge.value = response
      challenges.value = challenges.value.map(challenge => challenge.id === id ? response : challenge)
      invalidateCatalog()
      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo publicar el desafío.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Fetch a single challenge by ID
   */
  async function getChallenge(id: string): Promise<Challenge> {
    loading.value = true
    error.value = null
    try {
      const response = await apiFetch<Challenge>(`/challenges/${id}`, {
        method: 'GET',
      })
      currentChallenge.value = response
      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo obtener el desafío.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Fetch the privacy-safe public projection for an open catalog challenge.
   */
  async function getCatalogChallenge(id: string, signal?: AbortSignal): Promise<PublicChallengeDetail> {
    const request = ++latestPublicDetailRequest.value
    loading.value = true
    error.value = null
    try {
      const response = await apiFetch<PublicChallengeDetailResponse>(
        `/challenges/catalog/${encodeURIComponent(id)}`,
        { method: 'GET', ...(signal ? { signal } : {}) },
      )
      const normalizedAttachments: ChallengeAttachment[] = (response.attachments || []).map(attachment => ({
        id: attachment.id,
        challenge_id: attachment.challenge_id || response.id,
        file_name: attachment.file_name,
        file_size_bytes: attachment.file_size_bytes,
        mime_type: attachment.mime_type,
        download_url: attachment.download_url,
        created_at: attachment.created_at,
      }))
      const normalized: PublicChallengeDetail = {
        id: response.id,
        company_id: response.company_id,
        ...(typeof response.company_name === 'string' && response.company_name.trim()
          ? { company_name: response.company_name.trim() }
          : {}),
        title: response.title,
        difficulty_level: response.difficulty_level,
        modality: response.modality,
        min_semester: response.min_semester,
        economic_sector: response.economic_sector,
        required_skills: Array.isArray(response.required_skills) ? [...response.required_skills] : [],
        knowledge_areas: Array.isArray(response.knowledge_areas) ? [...response.knowledge_areas] : [],
        created_at: response.created_at,
        description: response.description,
        business_process: response.business_process,
        status: response.status,
        updated_at: response.updated_at,
        attachments: normalizedAttachments,
      }
      if (!signal?.aborted && request === latestPublicDetailRequest.value) currentChallenge.value = normalized
      return normalized
    } catch (err: unknown) {
      if (!signal?.aborted && request === latestPublicDetailRequest.value) {
        error.value = extractApiErrorMessage(err, 'No se pudo cargar el detalle público del desafío.')
      }
      throw err
    } finally {
      if (request === latestPublicDetailRequest.value) loading.value = false
    }
  }

  /**
   * Partially update a challenge's functional attributes (HU-06 / HU-08)
   */
  async function updateChallenge(id: string, payload: ChallengeUpdatePayload): Promise<Challenge> {
    loading.value = true
    error.value = null
    try {
      const response = await apiFetch<Challenge>(`/challenges/${id}`, {
        method: 'PATCH',
        body: payload,
      })
      currentChallenge.value = response
      const index = challenges.value.findIndex(c => c.id === id)
      if (index !== -1) {
        challenges.value[index] = response
      }
      invalidateCatalog()
      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo actualizar el desafío.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Voluntarily close a challenge with mandatory justification (HU-08)
   */
  async function closeChallenge(
    id: string,
    payload: ChallengeClosePayload | string,
  ): Promise<Challenge> {
    loading.value = true
    error.value = null
    try {
      const body: ChallengeClosePayload = typeof payload === 'string'
        ? { closure_reason: payload }
        : { closure_reason: payload.closure_reason }
      const response = await apiFetch<Challenge>(`/challenges/${id}/close`, {
        method: 'POST',
        body,
      })
      currentChallenge.value = response
      const index = challenges.value.findIndex(c => c.id === id)
      if (index !== -1) {
        challenges.value[index] = response
      }
      invalidateCatalog()
      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo cerrar el desafío.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Fetch company's own challenges portfolio (HU-08)
   */
  async function fetchCompanyChallenges(
    params: { page?: number; limit?: number; status?: string } = {},
  ): Promise<PaginatedResponse<Challenge>> {
    loading.value = true
    error.value = null
    try {
      const query: Record<string, string | number> = {}
      if (params.page) query.page = params.page
      if (params.limit) query.limit = params.limit
      if (params.status) query.status = params.status

      const response = await apiFetch<PaginatedResponse<Challenge>>('/challenges/company/me', {
        method: 'GET',
        query,
      })
      challenges.value = response.items
      pagination.value = response
      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo cargar el portafolio de desafíos.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Fetch public challenge catalog with multi-criteria filtering (HU-09, HU-10)
   */
  async function fetchCatalog(
    filters: ChallengeCatalogFilter = {},
  ): Promise<ChallengeCatalogResponse> {
    const request = ++catalogRequest.value
    catalogLoading.value = true
    catalogError.value = null
    try {
      const query: Record<string, string | number> = {}
      if (filters.q) query.q = filters.q
      if (filters.economic_sector || filters.sector) {
        query.economic_sector = filters.economic_sector || filters.sector || ''
      }
      if (filters.modality) query.modality = filters.modality
      if (filters.difficulty_level || filters.difficulty) {
        query.difficulty_level = filters.difficulty_level || filters.difficulty || ''
      }
      if (filters.skill) query.skill = filters.skill
      if (filters.knowledge_area) query.knowledge_area = filters.knowledge_area
      if (filters.min_semester !== undefined) query.min_semester = filters.min_semester
      if (filters.page) query.page = filters.page
      if (filters.limit || filters.page_size) query.limit = filters.limit || filters.page_size || 10

      const response = await apiFetch<ChallengeCatalogResponse>('/challenges/catalog', {
        method: 'GET',
        query,
      })
      if (request === catalogRequest.value) {
        catalog.value = response
      }
      return response
    } catch (err: unknown) {
      if (request === catalogRequest.value) {
        const fetchError = err as { data?: { detail?: unknown }; message?: string }
        catalogError.value = typeof fetchError?.data?.detail === 'string'
          ? fetchError.data.detail
          : 'No se pudo cargar el catálogo de desafíos.'
      }
      throw err
    } finally {
      if (request === catalogRequest.value) {
        catalogLoading.value = false
      }
    }
  }

  /**
   * Upload technical file attachment for a challenge (HU-07)
   */
  async function uploadAttachment(challengeId: string, file: File): Promise<ChallengeAttachment> {
    loading.value = true
    error.value = null
    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await apiFetch<ChallengeAttachment>(
        `/challenges/${challengeId}/attachments`,
        {
          method: 'POST',
          body: formData,
        },
      )

      if (currentChallenge.value && currentChallenge.value.id === challengeId) {
        if (!currentChallenge.value.attachments) {
          currentChallenge.value.attachments = []
        }
        currentChallenge.value.attachments.push(response)
      }

      return response
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo subir el archivo adjunto.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * List attachments with fresh ephemeral signed URLs for an owned challenge (HU-07)
   */
  async function getChallengeAttachments(
    challengeId: string,
  ): Promise<ChallengeAttachment[]> {
    loading.value = true
    error.value = null
    try {
      const items = await apiFetch<Array<Omit<ChallengeAttachment, 'challenge_id'> & { challenge_id?: string }>>(
        `/challenges/${encodeURIComponent(challengeId)}/attachments`,
        {
          method: 'GET',
        },
      )
      const normalized = items.map(item => ({
        ...item,
        challenge_id: item.challenge_id || challengeId,
      }))
      if (currentChallenge.value && currentChallenge.value.id === challengeId) {
        currentChallenge.value.attachments = normalized
      }
      return normalized
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudieron cargar los archivos adjuntos.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Obtain an ephemeral signed URL to download a technical attachment (HU-07)
   */
  async function getAttachmentDownloadUrl(
    challengeId: string,
    attachmentId: string,
  ): Promise<AttachmentDownloadResponse> {
    loading.value = true
    error.value = null
    try {
      const attachments = await apiFetch<Array<AttachmentDownloadResponse & { id: string }>>(
        `/challenges/${challengeId}/attachments`,
        {
          method: 'GET',
        },
      )
      const attachment = attachments.find(item => item.id === attachmentId)
      if (!attachment) {
        throw new Error('El archivo ya no se encuentra asociado al reto.')
      }
      return attachment
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo generar el enlace de descarga.')
      throw err
    } finally {
      loading.value = false
    }
  }

  /**
   * Delete an attachment from a challenge (HU-07)
   */
  async function deleteAttachment(challengeId: string, attachmentId: string): Promise<void> {
    loading.value = true
    error.value = null
    try {
      await apiFetch<unknown>(`/challenges/${challengeId}/attachments/${attachmentId}`, {
        method: 'DELETE',
      })

      if (currentChallenge.value?.attachments) {
        currentChallenge.value.attachments = currentChallenge.value.attachments.filter(
          att => att.id !== attachmentId,
        )
      }
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'No se pudo eliminar el archivo adjunto.')
      throw err
    } finally {
      loading.value = false
    }
  }

  return {
    // Reactive states
    challenges,
    currentChallenge,
    pagination,
    loading,
    error,

    // Computed helpers
    hasChallenges,
    totalChallenges,
    activeChallenges,
    draftChallenges,
    closedChallenges,

    // Methods
    clearError,
    clearCurrentChallenge,
    invalidateCatalog,
    createChallenge,
    publishChallenge,
    getChallenge,
    getCatalogChallenge,
    updateChallenge,
    closeChallenge,
    fetchCompanyChallenges,
    catalog,
    catalogLoading,
    catalogError,
    fetchCatalog,
    uploadAttachment,
    getChallengeAttachments,
    getAttachmentDownloadUrl,
    deleteAttachment,
  }
}
