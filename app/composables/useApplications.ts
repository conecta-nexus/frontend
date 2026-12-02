import { ref } from 'vue'
import type {
  ApplicationAcceptResponse,
  ApplicationStatus,
  CompanyApplicationItem,
  StudentApplicationDetail,
  StudentApplicationListItem,
} from '~/types/application'
import { extractApiErrorMessage } from '~/utils/errors'

export interface ApplicationCreatePayload {
  challenge_id: string
  motivation_letter: string
}

export interface StudentApplicationResponse {
  id: string
  student_id: string
  challenge_id: string
  motivation_letter: string
  status: ApplicationStatus | string
  feedback_reason?: string | null
  created_at: string
  updated_at: string
}

export const MOTIVATION_MIN_LENGTH = 50
export const MOTIVATION_MAX_LENGTH = 2000
export const REJECTION_REASON_MIN_LENGTH = 15

const unicodeWhitespace = /\p{White_Space}/u

function isPythonWhitespace(character: string): boolean {
  const code = character.charCodeAt(0)
  return unicodeWhitespace.test(character) || (code >= 0x1C && code <= 0x1F)
}

// Match the serializer's Python str.strip(), including its four extra separators.
export function normalizeMotivationLetter(value: string): string {
  let start = 0
  let end = value.length
  while (start < end && isPythonWhitespace(value.charAt(start))) start++
  while (end > start && isPythonWhitespace(value.charAt(end - 1))) end--
  return value.slice(start, end)
}

export function getApplicationErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined
  const apiError = err as {
    status?: number
    statusCode?: number
    response?: { status?: number }
  }
  return apiError.status ?? apiError.statusCode ?? apiError.response?.status
}

export function formatApplicationError(err: unknown): string {
  const status = getApplicationErrorStatus(err)
  if (status === 409) {
    return 'Ya enviaste una postulación para este reto.'
  }
  if (status === 401) {
    return 'Tu sesión ha expirado. Inicia sesión nuevamente para postularte.'
  }
  if (status === 403) {
    return 'Solo los estudiantes habilitados pueden postularse a los retos.'
  }
  if (status === 404) {
    return 'Este reto ya no se encuentra disponible.'
  }
  if (status === 422) {
    return 'El reto no se encuentra abierto para recibir nuevas postulaciones.'
  }
  if (status === 502 || status === 503) {
    return 'El servicio de postulaciones no está disponible temporalmente. Intenta de nuevo.'
  }

  return extractApiErrorMessage(
    err,
    'No fue posible enviar tu postulación. Verifica tus datos e intenta nuevamente.',
  )
}

export function useApplications() {
  const { apiFetch } = useApi()
  const submitting = ref(false)
  const error = ref<string | null>(null)
  const applications = ref<CompanyApplicationItem[]>([])
  const loadingApplications = ref(false)
  const decisionSubmitting = ref(false)
  const decisionError = ref<string | null>(null)
  let latestSubmitSeq = 0

  function resetState() {
    latestSubmitSeq += 1
    submitting.value = false
    error.value = null
  }

  async function submitApplication(
    payload: ApplicationCreatePayload,
  ): Promise<StudentApplicationResponse> {
    if (submitting.value) {
      throw new Error('Ya hay un envío de postulación en curso.')
    }

    const capturedSeq = ++latestSubmitSeq
    submitting.value = true
    error.value = null

    try {
      return await apiFetch<StudentApplicationResponse>('/applications/', {
        method: 'POST',
        body: {
          challenge_id: payload.challenge_id,
          motivation_letter: normalizeMotivationLetter(payload.motivation_letter),
        },
      })
    } catch (err: unknown) {
      if (capturedSeq === latestSubmitSeq) {
        error.value = formatApplicationError(err)
      }
      throw err
    } finally {
      if (capturedSeq === latestSubmitSeq) {
        submitting.value = false
      }
    }
  }

  async function fetchChallengeApplications(
    challengeId: string,
    statusFilter?: ApplicationStatus,
  ): Promise<CompanyApplicationItem[]> {
    loadingApplications.value = true
    decisionError.value = null
    try {
      const response = await apiFetch<CompanyApplicationItem[]>(
        `/applications/challenge/${encodeURIComponent(challengeId)}/`,
        {
          method: 'GET',
          ...(statusFilter ? { query: { status: statusFilter } } : {}),
        },
      )
      applications.value = Array.isArray(response) ? response : []
      return applications.value
    } catch (err: unknown) {
      decisionError.value = extractApiErrorMessage(
        err,
        'No fue posible cargar las postulaciones de este reto.',
      )
      throw err
    } finally {
      loadingApplications.value = false
    }
  }

  async function fetchApplicationReview(applicationId: string): Promise<CompanyApplicationItem> {
    decisionError.value = null
    try {
      const detail = await apiFetch<CompanyApplicationItem>(
        `/applications/${encodeURIComponent(applicationId)}/review/`,
        { method: 'GET' },
      )
      const index = applications.value.findIndex(item => item.id === applicationId)
      if (index !== -1) {
        applications.value[index] = detail
      }
      return detail
    } catch (err: unknown) {
      decisionError.value = extractApiErrorMessage(
        err,
        'No fue posible cargar el detalle de la postulación.',
      )
      throw err
    }
  }

  async function acceptApplication(applicationId: string): Promise<ApplicationAcceptResponse> {
    decisionSubmitting.value = true
    decisionError.value = null
    try {
      const response = await apiFetch<ApplicationAcceptResponse>(
        `/applications/${encodeURIComponent(applicationId)}/accept/`,
        {
          method: 'POST',
          retry: 0,
        },
      )
      applications.value = applications.value.map(item => {
        if (item.id === applicationId) {
          return {
            ...item,
            status: response.status,
            updated_at: response.updated_at,
            ...(response.contact_reveal ? { contacts: response.contact_reveal } : {}),
          }
        }
        if (item.status === 'PENDING') {
          return {
            ...item,
            status: 'REJECTED',
          }
        }
        return item
      })
      return response
    } catch (err: unknown) {
      decisionError.value = extractApiErrorMessage(
        err,
        'No fue posible aceptar al candidato. Intenta nuevamente.',
      )
      throw err
    } finally {
      decisionSubmitting.value = false
    }
  }

  async function rejectApplication(
    applicationId: string,
    feedbackReason: string,
  ): Promise<StudentApplicationResponse> {
    decisionSubmitting.value = true
    decisionError.value = null
    try {
      const cleaned = normalizeMotivationLetter(feedbackReason)
      const response = await apiFetch<StudentApplicationResponse>(
        `/applications/${encodeURIComponent(applicationId)}/reject/`,
        {
          method: 'POST',
          retry: 0,
          body: { feedback_reason: cleaned },
        },
      )
      applications.value = applications.value.map(item =>
        item.id === applicationId
          ? {
              ...item,
              status: response.status,
              feedback_reason: response.feedback_reason ?? cleaned,
              updated_at: response.updated_at,
            }
          : item,
      )
      return response
    } catch (err: unknown) {
      decisionError.value = extractApiErrorMessage(
        err,
        'No fue posible rechazar la postulación. Intenta nuevamente.',
      )
      throw err
    } finally {
      decisionSubmitting.value = false
    }
  }

  async function cancelApplication(applicationId: string): Promise<StudentApplicationResponse> {
    decisionSubmitting.value = true
    decisionError.value = null
    try {
      return await apiFetch<StudentApplicationResponse>(
        `/applications/${encodeURIComponent(applicationId)}/cancel/`,
        {
          method: 'POST',
          retry: 0,
        },
      )
    } catch (err: unknown) {
      decisionError.value = extractApiErrorMessage(
        err,
        'No fue posible cancelar la postulación.',
      )
      throw err
    } finally {
      decisionSubmitting.value = false
    }
  }

  async function fetchMyApplications(): Promise<StudentApplicationListItem[]> {
    loadingApplications.value = true
    decisionError.value = null
    try {
      const response = await apiFetch<{ results?: StudentApplicationListItem[] } | StudentApplicationListItem[]>(
        '/applications/me/',
        { method: 'GET' },
      )
      return Array.isArray(response) ? response : (response.results ?? [])
    } finally {
      loadingApplications.value = false
    }
  }

  async function fetchMyApplicationDetail(applicationId: string): Promise<StudentApplicationDetail> {
    decisionError.value = null
    return await apiFetch<StudentApplicationDetail>(
      `/applications/${encodeURIComponent(applicationId)}/`,
      { method: 'GET' },
    )
  }

  return {
    submitting,
    error,
    applications,
    loadingApplications,
    decisionSubmitting,
    decisionError,
    submitApplication,
    fetchChallengeApplications,
    fetchApplicationReview,
    acceptApplication,
    rejectApplication,
    cancelApplication,
    fetchMyApplications,
    fetchMyApplicationDetail,
    resetState,
  }
}
