<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useChallenges } from '~/composables/useChallenges'
import type { Challenge } from '~/types/challenge'
import { extractApiErrorMessage } from '~/utils/errors'

const MINIMUM_REASON_LENGTH = 15

const props = withDefaults(defineProps<{
  challenge?: Challenge | null
  challengeId?: string
  challengeTitle?: string
  isOpen: boolean
}>(), {
  challenge: null,
  challengeId: '',
  challengeTitle: '',
})

const emit = defineEmits<{
  'update:isOpen': [isOpen: boolean]
  closed: [challenge: Challenge]
}>()

const { closeChallenge } = useChallenges()
const toast = useToast()
const reason = ref('')
const submitting = ref(false)
const submissionError = ref<string | null>(null)
const hasAttemptedSubmit = ref(false)

const normalizedReason = computed(() => reason.value.trim())
const characterCount = computed(() => normalizedReason.value.length)
const isReasonValid = computed(
  () => characterCount.value >= MINIMUM_REASON_LENGTH,
)
const selectedChallengeId = computed(
  () => props.challenge?.id || props.challengeId,
)
const selectedChallengeTitle = computed(
  () => props.challenge?.title || props.challengeTitle || 'Reto no disponible',
)

function resetForm() {
  reason.value = ''
  submissionError.value = null
  hasAttemptedSubmit.value = false
}

function requestClose() {
  if (submitting.value) return
  emit('update:isOpen', false)
}

async function confirmClosure() {
  hasAttemptedSubmit.value = true
  submissionError.value = null

  if (!selectedChallengeId.value || !isReasonValid.value || submitting.value) return

  submitting.value = true
  try {
    const updatedChallenge = await closeChallenge(selectedChallengeId.value, {
      closure_reason: normalizedReason.value,
    })
    toast.add({
      title: 'Reto cerrado',
      description: `${selectedChallengeTitle.value} fue retirado del catálogo público.`,
      color: 'success',
      icon: 'i-lucide-check-circle',
    })
    emit('closed', updatedChallenge)
    emit('update:isOpen', false)
    resetForm()
  } catch (error: unknown) {
    submissionError.value = extractApiErrorMessage(
      error,
      'No fue posible cerrar el reto. Intenta nuevamente.',
    )
  } finally {
    submitting.value = false
  }
}

watch(
  () => [props.isOpen, selectedChallengeId.value] as const,
  ([isOpen, challengeId], [wasOpen, previousChallengeId]) => {
    if (isOpen && (!wasOpen || challengeId !== previousChallengeId)) resetForm()
    if (!isOpen && wasOpen && !submitting.value) resetForm()
  },
)
</script>

<template>
  <UModal
    :open="isOpen"
    title="Cerrar reto empresarial"
    description="Esta acción retirará el reto del catálogo y quedará registrada en su historial."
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
        id="challenge-closure-form"
        class="space-y-5"
        @submit.prevent="confirmClosure"
      >
        <div class="rounded-2xl border-2 border-neutral-900/20 bg-neutral-50 p-4 dark:border-neutral-700 dark:bg-neutral-900">
          <p class="text-xs font-black uppercase tracking-wider text-text-muted">
            Reto seleccionado
          </p>
          <p class="mt-1 text-sm font-black text-text-main">
            {{ selectedChallengeTitle }}
          </p>
        </div>

        <div
          class="flex items-start gap-3 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-sm font-bold text-amber-950 dark:border-amber-400 dark:bg-amber-950/40 dark:text-amber-100"
          role="note"
        >
          <span class="text-xl" aria-hidden="true">⚠</span>
          <p>
            El cierre voluntario retirará inmediatamente este reto del catálogo público y congelará las postulaciones activas.
          </p>
        </div>

        <div>
          <label
            for="closure-reason"
            class="mb-2 block text-sm font-black text-text-main"
          >
            Justificación del cierre
          </label>
          <UTextarea
            id="closure-reason"
            v-model="reason"
            name="closure_reason"
            :rows="5"
            :maxlength="500"
            autoresize
            required
            :disabled="submitting"
            :aria-invalid="hasAttemptedSubmit && !isReasonValid"
            aria-describedby="closure-reason-help closure-reason-count closure-reason-error"
            placeholder="Explica por qué se cerrará este reto empresarial."
            class="w-full"
          />
          <div class="mt-2 flex flex-col gap-1 text-xs sm:flex-row sm:items-center sm:justify-between">
            <p id="closure-reason-help" class="font-semibold text-text-muted">
              Escribe una razón clara de al menos 15 caracteres.
            </p>
            <p
              id="closure-reason-count"
              class="font-black"
              :class="isReasonValid ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'"
              aria-live="polite"
            >
              {{ characterCount }} / {{ MINIMUM_REASON_LENGTH }} caracteres mínimos
            </p>
          </div>
          <p
            v-if="hasAttemptedSubmit && !isReasonValid"
            id="closure-reason-error"
            class="mt-2 text-xs font-bold text-institutional-700 dark:text-institutional-300"
            role="alert"
          >
            La justificación debe contener al menos 15 caracteres sin contar espacios externos.
          </p>
        </div>

        <div
          v-if="submissionError"
          role="alert"
          class="rounded-2xl border-2 border-institutional-600 bg-institutional-50 p-3 text-sm font-bold text-institutional-700 dark:bg-institutional-950/40 dark:text-institutional-300"
        >
          {{ submissionError }}
        </div>
      </form>
    </template>

    <template #footer>
      <div class="flex w-full flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="min-h-11 rounded-xl border-2 border-neutral-900 bg-surface px-5 py-2.5 text-sm font-black text-text-main disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-600"
          :disabled="submitting"
          @click="requestClose"
        >
          Cancelar
        </button>
        <button
          type="submit"
          form="challenge-closure-form"
          class="min-h-11 rounded-xl border-2 border-neutral-900 bg-institutional-600 px-5 py-2.5 text-sm font-black text-white shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] disabled:cursor-not-allowed disabled:opacity-50 dark:border-institutional-400 dark:shadow-none"
          :disabled="!selectedChallengeId || !isReasonValid || submitting"
        >
          <span
            v-if="submitting"
            class="mr-2 inline-block size-4 animate-spin rounded-full border-2 border-white/40 border-t-white align-[-0.2em]"
            aria-hidden="true"
          />
          {{ submitting ? 'Cerrando reto…' : 'Confirmar cierre voluntario' }}
        </button>
      </div>
    </template>
  </UModal>
</template>
