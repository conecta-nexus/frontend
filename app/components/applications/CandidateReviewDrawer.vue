<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ApplicationRejectModal from '~/components/applications/ApplicationRejectModal.vue'
import MatchContactCard from '~/components/applications/MatchContactCard.vue'
import { useApplications } from '~/composables/useApplications'
import type { CompanyApplicationItem } from '~/types/application'
import type { Challenge } from '~/types/challenge'
import { extractApiErrorMessage } from '~/utils/errors'

const props = defineProps<{
  challenge: Pick<Challenge, 'id' | 'title' | 'status'> | null
  isOpen: boolean
}>()

const emit = defineEmits<{
  'update:isOpen': [isOpen: boolean]
  accepted: [payload: { challengeId: string; applicationId: string; challengeStatus: string }]
  rejected: [payload: { challengeId: string; applicationId: string }]
}>()

const {
  applications,
  loadingApplications,
  decisionSubmitting,
  fetchChallengeApplications,
  fetchApplicationReview,
  acceptApplication,
} = useApplications()
const toast = useToast()

type StatusFilter = 'ALL' | 'PENDING' | 'ACCEPTED' | 'REJECTED'

const selectedStatus = ref<StatusFilter>('ALL')
const selectedApplicationId = ref<string | null>(null)
const loadError = ref<string | null>(null)
const isAcceptConfirmOpen = ref(false)
const isRejectModalOpen = ref(false)

const statusBadgeConfig: Record<string, { label: string; classes: string }> = {
  PENDING: {
    label: 'Pendiente',
    classes: 'border-amber-600 bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
  },
  UNDER_REVIEW: {
    label: 'En revisión',
    classes: 'border-blue-600 bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200',
  },
  ACCEPTED: {
    label: 'Aceptada',
    classes: 'border-emerald-700 bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200',
  },
  REJECTED: {
    label: 'Rechazada',
    classes: 'border-institutional-600 bg-institutional-100 text-institutional-900 dark:bg-institutional-950/60 dark:text-institutional-200',
  },
  CANCELLED: {
    label: 'Cancelada',
    classes: 'border-neutral-500 bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200',
  },
}

function getStatusMeta(value: string) {
  return (
    statusBadgeConfig[value] ?? {
      label: value,
      classes: 'border-neutral-500 bg-neutral-100 text-neutral-800',
    }
  )
}

const filterTabs: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'Todas' },
  { value: 'PENDING', label: 'Pendientes' },
  { value: 'ACCEPTED', label: 'Aceptadas' },
  { value: 'REJECTED', label: 'Rechazadas' },
]

const filteredApplications = computed(() => {
  if (selectedStatus.value === 'ALL') return applications.value
  return applications.value.filter(item => item.status === selectedStatus.value)
})

const selectedApplication = computed<CompanyApplicationItem | null>(() => {
  const list = filteredApplications.value
  if (list.length === 0) return null
  if (selectedApplicationId.value) {
    const match = list.find(item => item.id === selectedApplicationId.value)
    if (match) return match
  }
  return list[0] ?? null
})

function candidateDisplayName(app: CompanyApplicationItem | null): string {
  const fullName = app?.student_profile?.full_name?.trim()
  if (fullName) return fullName
  return app ? `Estudiante ${app.student_id.slice(0, 8)}` : 'Candidato UFPS'
}

async function loadApplications() {
  if (!props.challenge?.id) return
  loadError.value = null
  try {
    const list = await fetchChallengeApplications(props.challenge.id)
    selectedApplicationId.value = list[0]?.id ?? null
  } catch (err: unknown) {
    loadError.value = extractApiErrorMessage(
      err,
      'No fue posible cargar las postulaciones para este reto.',
    )
  }
}

async function selectCandidate(application: CompanyApplicationItem) {
  selectedApplicationId.value = application.id
  try {
    await fetchApplicationReview(application.id)
  } catch {
    // List projection remains visible even if optional refresh fails.
  }
}

async function confirmAcceptance() {
  if (!selectedApplication.value || decisionSubmitting.value || !props.challenge) return
  try {
    const response = await acceptApplication(selectedApplication.value.id)
    isAcceptConfirmOpen.value = false
    toast.add({
      title: 'Candidato aceptado',
      description: `Se bloqueó el reto y se desbloqueó el contacto con ${candidateDisplayName(selectedApplication.value)}.`,
      color: 'success',
      icon: 'i-lucide-check-circle',
    })
    emit('accepted', {
      challengeId: props.challenge.id,
      applicationId: selectedApplication.value.id,
      challengeStatus: response.challenge_status ?? 'IN_PROGRESS',
    })
  } catch (err: unknown) {
    toast.add({
      title: 'No fue posible aceptar la postulación',
      description: extractApiErrorMessage(err, 'Intenta nuevamente.'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  }
}

function handleRejected(payload: { applicationId: string; feedback_reason: string }) {
  if (!props.challenge) return
  applications.value = applications.value.map(item =>
    item.id === payload.applicationId
      ? {
          ...item,
          status: 'REJECTED',
          feedback_reason: payload.feedback_reason,
        }
      : item,
  )
  emit('rejected', {
    challengeId: props.challenge.id,
    applicationId: payload.applicationId,
  })
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

watch(
  () => [props.isOpen, props.challenge?.id] as const,
  ([isOpen, challengeId], [wasOpen, prevChallengeId]) => {
    if (isOpen && challengeId && (!wasOpen || challengeId !== prevChallengeId)) {
      selectedStatus.value = 'ALL'
      selectedApplicationId.value = null
      isAcceptConfirmOpen.value = false
      isRejectModalOpen.value = false
      void loadApplications()
    }
  },
)
</script>

<template>
  <div>
    <USlideover
      :open="isOpen"
      side="right"
      title="Evaluación de postulaciones"
      :description="challenge?.title || 'Revisión de candidatos'"
      :ui="{
        overlay: 'bg-neutral-950/45 backdrop-blur-[1px]',
        content: 'w-full max-w-2xl border-l-2 border-neutral-900 bg-surface text-text-main shadow-[-6px_0px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-700',
        header: 'border-b-2 border-neutral-900/15 bg-canvas/70 px-5 py-4 pr-14 dark:border-neutral-700 dark:bg-neutral-900/70',
        body: 'flex-1 overflow-y-auto px-5 py-5',
        title: 'text-lg font-black tracking-tight text-text-main',
        description: 'mt-0.5 text-xs font-bold text-text-muted',
      }"
      @update:open="val => emit('update:isOpen', val)"
    >
      <template #body>
        <div class="space-y-5">
          <div
            class="flex flex-wrap gap-2"
            role="tablist"
            aria-label="Filtrar candidatos por estado"
          >
            <button
              v-for="tab in filterTabs"
              :key="tab.value"
              type="button"
              role="tab"
              aria-controls="candidate-review-panel"
              :aria-selected="selectedStatus === tab.value"
              :class="[
                selectedStatus === tab.value
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900'
                  : 'border-neutral-900/30 bg-surface text-text-muted hover:text-text-main dark:border-neutral-700',
                'inline-flex min-h-10 items-center rounded-full border-2 px-4 py-2 text-xs font-black transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-institutional-500',
              ]"
              @click="selectedStatus = tab.value"
            >
              {{ tab.label }}
            </button>
          </div>

          <div
            v-if="loadError"
            role="alert"
            class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-institutional-600 bg-institutional-50 p-4 dark:bg-institutional-950/40"
          >
            <p class="text-sm font-bold text-institutional-700 dark:text-institutional-300">
              {{ loadError }}
            </p>
            <button
              type="button"
              class="inline-flex min-h-10 items-center rounded-xl bg-institutional-600 px-4 py-2 text-xs font-black text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-institutional-500"
              @click="loadApplications"
            >
              Reintentar
            </button>
          </div>

          <div
            v-else-if="loadingApplications"
            class="space-y-3"
            aria-label="Cargando postulaciones"
          >
            <div
              v-for="row in 3"
              :key="row"
              class="h-20 animate-pulse rounded-2xl border-2 border-neutral-300 bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800"
            />
          </div>

          <div
            v-else-if="filteredApplications.length === 0"
            id="candidate-review-panel"
            role="tabpanel"
            class="rounded-3xl border-2 border-dashed border-neutral-400 bg-neutral-50 px-6 py-10 text-center dark:border-neutral-700 dark:bg-neutral-900"
          >
            <p class="text-base font-black text-text-main">
              No hay postulaciones en esta categoría
            </p>
            <p class="mt-1 text-xs font-medium text-text-muted">
              Las postulaciones enviadas por estudiantes aparecerán aquí para su revisión.
            </p>
          </div>

          <div
            v-else
            id="candidate-review-panel"
            role="tabpanel"
            class="space-y-5"
          >
            <!-- Candidate selector list -->
            <ul class="grid gap-2.5" aria-label="Lista de candidatos">
              <li v-for="item in filteredApplications" :key="item.id">
                <button
                  type="button"
                  data-testid="candidate-list-item"
                  :aria-pressed="selectedApplication?.id === item.id"
                  :class="[
                    selectedApplication?.id === item.id
                      ? 'border-neutral-900 bg-pastel-blue/40 shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-200 dark:bg-pastel-blue/15 dark:shadow-[3px_3px_0px_0px_rgba(255,255,255,0.12)]'
                      : 'border-neutral-900/25 bg-surface hover:border-neutral-900 dark:border-neutral-700 dark:hover:border-neutral-500',
                    'flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-institutional-500',
                  ]"
                  @click="selectCandidate(item)"
                >
                  <div class="min-w-0">
                    <p class="truncate text-sm font-black text-text-main">
                      {{ candidateDisplayName(item) }}
                    </p>
                    <p class="mt-0.5 text-xs font-semibold text-text-muted">
                      <span v-if="item.student_profile?.current_semester">
                        Semestre {{ item.student_profile.current_semester }}.º
                      </span>
                      <span v-if="item.created_at">
                        · {{ formatDate(item.created_at) }}
                      </span>
                    </p>
                  </div>

                  <span
                    data-testid="candidate-status-pill"
                    :class="[
                      getStatusMeta(item.status).classes,
                      'shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-black',
                    ]"
                  >
                    {{ getStatusMeta(item.status).label }}
                  </span>
                </button>
              </li>
            </ul>

            <!-- Selected candidate full review card -->
            <article
              v-if="selectedApplication"
              data-testid="candidate-review-detail"
              class="space-y-5 rounded-3xl border-2 border-neutral-900 bg-canvas p-5 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-600 dark:bg-neutral-900 dark:shadow-[4px_4px_0px_0px_rgba(255,255,255,0.12)]"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <h3 class="break-words text-xl font-black text-text-main">
                    {{ candidateDisplayName(selectedApplication) }}
                  </h3>
                  <p class="mt-1 text-xs font-bold text-text-muted">
                    {{ selectedApplication.student_profile?.academic_program || 'Ingeniería UFPS' }}
                    <span v-if="selectedApplication.student_profile?.current_semester">
                      · Semestre {{ selectedApplication.student_profile.current_semester }}.º
                    </span>
                  </p>
                </div>
                <span
                  data-testid="selected-candidate-status-pill"
                  :class="[
                    getStatusMeta(selectedApplication.status).classes,
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-black',
                  ]"
                >
                  {{ getStatusMeta(selectedApplication.status).label }}
                </span>
              </div>

              <div
                v-if="selectedApplication.student_profile?.technical_skills?.length"
                class="space-y-2"
              >
                <p class="text-xs font-black uppercase tracking-wider text-text-muted">
                  Habilidades técnicas
                </p>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="skill in selectedApplication.student_profile.technical_skills"
                    :key="skill"
                    class="rounded-full border border-neutral-900/30 bg-surface px-2.5 py-1 text-xs font-bold text-text-main dark:border-neutral-600"
                  >
                    {{ skill }}
                  </span>
                </div>
              </div>

              <div
                v-if="selectedApplication.student_profile?.interest_areas?.length"
                class="space-y-2"
              >
                <p class="text-xs font-black uppercase tracking-wider text-text-muted">
                  Áreas de interés
                </p>
                <div class="flex flex-wrap gap-1.5">
                  <span
                    v-for="area in selectedApplication.student_profile.interest_areas"
                    :key="area"
                    class="rounded-full border border-neutral-900/20 bg-pastel-coral/35 px-2.5 py-1 text-xs font-bold text-text-main dark:border-neutral-600"
                  >
                    {{ area }}
                  </span>
                </div>
              </div>

              <div class="space-y-2">
                <p class="text-xs font-black uppercase tracking-wider text-text-muted">
                  Carta de motivación
                </p>
                <p
                  data-testid="candidate-motivation-letter"
                  class="whitespace-pre-line break-words rounded-2xl border-2 border-neutral-900/15 bg-surface p-4 text-sm leading-relaxed text-text-main dark:border-neutral-700"
                >
                  {{ selectedApplication.motivation_letter }}
                </p>
              </div>

              <div
                v-if="selectedApplication.status === 'REJECTED' && selectedApplication.feedback_reason"
                class="rounded-2xl border-2 border-institutional-600/40 bg-institutional-50 p-4 dark:bg-institutional-950/40"
              >
                <p class="text-xs font-black uppercase tracking-wider text-institutional-700 dark:text-institutional-300">
                  Retroalimentación registrada
                </p>
                <p class="mt-1 break-words text-sm font-medium text-text-main">
                  {{ selectedApplication.feedback_reason }}
                </p>
              </div>

              <MatchContactCard
                v-if="selectedApplication.status === 'ACCEPTED' && selectedApplication.contacts?.student"
                :contact="selectedApplication.contacts.student"
                :contact-name="candidateDisplayName(selectedApplication)"
                counterpart-type="STUDENT"
                :challenge-title="challenge?.title"
              />
              <div
                v-else-if="selectedApplication.status === 'ACCEPTED'"
                class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-700/40 bg-emerald-50 p-4 dark:bg-emerald-950/35"
              >
                <p class="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  La postulación fue aceptada, pero el canal de contacto aún no se ha sincronizado.
                </p>
                <button
                  type="button"
                  class="inline-flex min-h-10 items-center rounded-xl border-2 border-neutral-900 bg-white px-3.5 py-1.5 text-xs font-black text-neutral-900 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
                  @click="selectCandidate(selectedApplication)"
                >
                  Actualizar contacto
                </button>
              </div>

              <div
                v-if="selectedApplication.status === 'PENDING'"
                class="flex flex-wrap items-center justify-end gap-3 border-t-2 border-border-subtle pt-4"
              >
                <button
                  type="button"
                  data-testid="reject-candidate-button"
                  class="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-neutral-900 bg-white px-4 py-2 text-sm font-black text-institutional-700 hover:bg-institutional-50 disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-institutional-500 dark:border-neutral-600 dark:bg-neutral-800 dark:text-institutional-300"
                  :disabled="decisionSubmitting"
                  @click="isRejectModalOpen = true"
                >
                  Rechazar candidato
                </button>
                <button
                  type="button"
                  data-testid="accept-candidate-button"
                  class="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-neutral-900 bg-emerald-600 px-5 py-2 text-sm font-black text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-transform hover:-translate-y-0.5 disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-emerald-400 dark:shadow-none"
                  :disabled="decisionSubmitting"
                  @click="isAcceptConfirmOpen = true"
                >
                  Aceptar candidato
                </button>
              </div>
            </article>
          </div>
        </div>
      </template>
    </USlideover>

    <!-- Acceptance Confirmation Alert Modal -->
    <UModal
      :open="isAcceptConfirmOpen"
      title="Confirmar aceptación del candidato"
      description="Al aceptar este candidato el reto pasará a estado En progreso (IN PROGRESS) y se notificará al estudiante. ¿Deseas continuar?"
      :dismissible="!decisionSubmitting"
      :close="!decisionSubmitting"
      :ui="{
        content: 'max-w-lg rounded-3xl border-2 border-neutral-900 bg-surface shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-600 dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.12)]',
        header: 'border-b-2 border-border-subtle',
        footer: 'border-t-2 border-border-subtle',
      }"
      @update:open="val => !decisionSubmitting && (isAcceptConfirmOpen = val)"
    >
      <template #body>
        <p class="text-sm font-medium leading-relaxed text-text-main">
          Al aceptar a <span class="font-black">{{ candidateDisplayName(selectedApplication) }}</span>, el reto pasará a estado
          <span class="font-black">IN PROGRESS</span>, las demás postulaciones pendientes quedarán rechazadas y se revelarán los datos de contacto recíprocos. ¿Deseas continuar?
        </p>
      </template>
      <template #footer>
        <div class="flex w-full flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            autofocus
            class="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-neutral-900 bg-white px-5 py-2 text-sm font-black text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-institutional-500 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            :disabled="decisionSubmitting"
            @click="isAcceptConfirmOpen = false"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="confirm-accept-button"
            class="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-neutral-900 bg-emerald-600 px-5 py-2 text-sm font-black text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:shadow-none"
            :disabled="decisionSubmitting"
            @click="confirmAcceptance"
          >
            {{ decisionSubmitting ? 'Confirmando…' : 'Confirmar aceptación' }}
          </button>
        </div>
      </template>
    </UModal>

    <ApplicationRejectModal
      :application="selectedApplication"
      :candidate-name="candidateDisplayName(selectedApplication)"
      :is-open="isRejectModalOpen"
      @update:is-open="val => (isRejectModalOpen = val)"
      @rejected="handleRejected"
    />
  </div>
</template>
