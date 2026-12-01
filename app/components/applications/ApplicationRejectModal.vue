<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  REJECTION_REASON_MIN_LENGTH,
  normalizeMotivationLetter,
  useApplications,
} from '~/composables/useApplications'
import type { CompanyApplicationItem } from '~/types/application'
import { extractApiErrorMessage } from '~/utils/errors'

const props = withDefaults(
  defineProps<{
    application: CompanyApplicationItem | null
    candidateName?: string
    isOpen: boolean
  }>(),
  {
    candidateName: 'Candidato UFPS',
  },
)

const emit = defineEmits<{
  'update:isOpen': [isOpen: boolean]
  rejected: [payload: { applicationId: string; feedback_reason: string }]
}>()

const { rejectApplication } = useApplications()
const toast = useToast()

const feedbackReason = ref('')
const submitting = ref(false)
const submissionError = ref<string | null>(null)
const hasAttemptedSubmit = ref(false)

const normalizedFeedback = computed(() => normalizeMotivationLetter(feedbackReason.value))
const characterCount = computed(() => normalizedFeedback.value.length)
const isFeedbackValid = computed(() => characterCount.value >= REJECTION_REASON_MIN_LENGTH)
const remainingCharacters = computed(() =>
  Math.max(0, REJECTION_REASON_MIN_LENGTH - characterCount.value),
)
const resolvedCandidateName = computed(
  () => props.application?.student_profile?.full_name?.trim() || props.candidateName,
)

function resetForm() {
  feedbackReason.value = ''
  submissionError.value = null
  hasAttemptedSubmit.value = false
}

function requestClose() {
  if (submitting.value) return
  emit('update:isOpen', false)
}

async function confirmRejection() {
  hasAttemptedSubmit.value = true
  submissionError.value = null

  if (!props.application || !isFeedbackValid.value || submitting.value) return

  submitting.value = true
  try {
    const result = await rejectApplication(props.application.id, normalizedFeedback.value)
    toast.add({
      title: 'Postulación rechazada',
      description: `Se notificó la decisión a ${resolvedCandidateName.value}.`,
      color: 'success',
      icon: 'i-lucide-check-circle',
    })
    emit('rejected', {
      applicationId: props.application.id,
      feedback_reason: result.feedback_reason ?? normalizedFeedback.value,
    })
    emit('update:isOpen', false)
    resetForm()
  } catch (err: unknown) {
    submissionError.value = extractApiErrorMessage(
      err,
      'No fue posible rechazar la postulación. Intenta nuevamente.',
    )
  } finally {
    submitting.value = false
  }
}

watch(
  () => [props.isOpen, props.application?.id] as const,
  ([isOpen, appId], [wasOpen, previousAppId]) => {
    if (isOpen && (!wasOpen || appId !== previousAppId)) resetForm()
    if (!isOpen && wasOpen && !submitting.value) resetForm()
  },
)
</script>

<template>
  <UModal
    :open="isOpen"
    title="Rechazar postulación"
    description="Proporciona una retroalimentación constructiva obligatoria. El reto permanecerá abierto para otros estudiantes."
    :dismissible="!submitting"
    :close="!submitting"
    :ui="{
      content: 'max-w-xl rounded-3xl border-2 border-neutral-900 bg-surface shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-600 dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.12)]',
      header: 'border-b-2 border-border-subtle',
      footer: 'border-t-2 border-border-subtle',
    }"
    @update:open="requestClose"
  >
    <template #body>
      <form
        id="application-reject-form"
        class="space-y-5"
        @submit.prevent="confirmRejection"
      >
        <div class="rounded-2xl border-2 border-neutral-900/20 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-900">
          <p class="text-xs font-black uppercase tracking-wider text-text-muted">
            Candidato evaluado
          </p>
          <p class="mt-1 text-sm font-black text-text-main">
            {{ resolvedCandidateName }}
          </p>
        </div>

        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label
              for="reject-feedback-reason"
              class="text-sm font-black text-text-main"
            >
              Motivo del rechazo *
            </label>
            <span
              data-testid="reject-character-counter"
              :class="[
                isFeedbackValid
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-institutional-700 dark:text-institutional-300',
                'text-xs font-black',
              ]"
            >
              {{ characterCount }} / {{ REJECTION_REASON_MIN_LENGTH }} caracteres mínimos
            </span>
          </div>

          <UTextarea
            id="reject-feedback-reason"
            v-model="feedbackReason"
            :rows="4"
            :maxlength="2000"
            :disabled="submitting"
            required
            aria-describedby="reject-feedback-hint"
            :aria-invalid="(hasAttemptedSubmit && !isFeedbackValid) || Boolean(submissionError)"
            placeholder="Explica de forma respetuosa y clara qué competencias o requisitos hicieron falta…"
            class="w-full"
          />

          <p id="reject-feedback-hint" class="text-xs font-semibold text-text-muted">
            <template v-if="isFeedbackValid">
              Retroalimentación válida. El reto seguirá abierto en el catálogo público.
            </template>
            <template v-else>
              Ingresa al menos {{ remainingCharacters }} carácter(es) adicional(es) para confirmar el rechazo.
            </template>
          </p>
        </div>

        <div
          v-if="submissionError"
          role="alert"
          class="rounded-2xl border-2 border-institutional-600 bg-institutional-50 px-4 py-3 text-sm font-bold text-institutional-700 dark:bg-institutional-950/40 dark:text-institutional-300"
        >
          {{ submissionError }}
        </div>
      </form>
    </template>

    <template #footer>
      <div class="flex w-full flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-neutral-900 bg-white px-5 py-2.5 text-sm font-black text-neutral-900 disabled:opacity-60 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
          :disabled="submitting"
          @click="requestClose"
        >
          Cancelar
        </button>
        <button
          type="submit"
          form="application-reject-form"
          data-testid="confirm-reject-button"
          class="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-neutral-900 bg-institutional-600 px-5 py-2.5 text-sm font-black text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none dark:border-institutional-400 dark:shadow-none"
          :disabled="!isFeedbackValid || submitting"
        >
          {{ submitting ? 'Rechazando…' : 'Confirmar rechazo' }}
        </button>
      </div>
    </template>
  </UModal>
</template>
