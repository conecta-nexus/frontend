<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AttachmentList from '~/components/challenges/AttachmentList.vue'
import AttachmentUploader from '~/components/challenges/AttachmentUploader.vue'
import ChallengeForm from '~/components/challenges/ChallengeForm.vue'
import { useAuth } from '~/composables/useAuth'
import { useChallenges } from '~/composables/useChallenges'
import type {
  Challenge,
  ChallengeAttachment,
  ChallengeCreatePayload,
  ChallengeUpdatePayload,
  InitialChallengeStatus,
} from '~/types/challenge'
import { extractApiErrorMessage } from '~/utils/errors'

definePageMeta({
  middleware: [
    'auth',
    () => {
      const { userRole } = useAuth()
      if (userRole.value !== 'COMPANY') {
        const toast = useToast()
        toast.add({
          title: 'Acceso restringido',
          description: 'La edición de retos está reservada para empresas y organizaciones aliadas.',
          color: 'warning',
          icon: 'i-lucide-shield-alert',
        })
        return navigateTo('/challenges')
      }
    },
  ],
})

useSeoMeta({
  title: 'Editar Reto — Conecta Nexus',
  description: 'Actualiza la información funcional de un reto empresarial propio.',
})

const route = useRoute()
const toast = useToast()
const { getChallenge, updateChallenge, getChallengeAttachments } = useChallenges()

const challenge = ref<Challenge | null>(null)
const attachments = ref<ChallengeAttachment[]>([])
const loadingChallenge = ref(true)
const busyAction = ref<InitialChallengeStatus | null>(null)
const pageError = ref<string | null>(null)

const challengeId = computed(() => {
  const rawId = route.params.id
  return Array.isArray(rawId) ? rawId[0] || '' : String(rawId || '')
})
const activeSection = computed(() =>
  route.query.section === 'files' ? 'files' : 'details',
)
const editable = computed(
  () => challenge.value?.status === 'DRAFT' || challenge.value?.status === 'OPEN',
)
const initialData = computed<ChallengeCreatePayload | null>(() => {
  const current = challenge.value
  if (!current || !editable.value) return null
  return {
    title: current.title,
    description: current.description,
    business_process: current.business_process,
    difficulty_level: current.difficulty_level,
    modality: current.modality,
    min_semester: current.min_semester,
    economic_sector: current.economic_sector,
    required_skills: [...current.required_skills],
    knowledge_areas: [...current.knowledge_areas],
    status: current.status,
  }
})

function preventUnload(event: BeforeUnloadEvent) {
  if (!busyAction.value) return
  event.preventDefault()
  event.returnValue = true
}

async function loadChallenge() {
  loadingChallenge.value = true
  pageError.value = null
  challenge.value = null
  try {
    if (!challengeId.value) throw new Error('El identificador del reto no es válido.')
    const loaded = await getChallenge(challengeId.value)
    challenge.value = loaded
    if (typeof getChallengeAttachments === 'function') {
      try {
        attachments.value = await getChallengeAttachments(challengeId.value)
      } catch {
        attachments.value = [...(loaded.attachments || [])]
      }
    } else {
      attachments.value = [...(loaded.attachments || [])]
    }
    if (loaded.status !== 'DRAFT' && loaded.status !== 'OPEN') {
      pageError.value = `El reto está en estado ${loaded.status} y ya no admite modificaciones.`
    }
  } catch (error: unknown) {
    pageError.value = extractApiErrorMessage(
      error,
      'No fue posible cargar el reto. Verifica que exista y pertenezca a tu organización.',
    )
  } finally {
    loadingChallenge.value = false
  }
}

function handleAttachmentUploaded(attachment: ChallengeAttachment) {
  if (!attachments.value.some(item => item.id === attachment.id)) {
    attachments.value = [...attachments.value, attachment]
  }
}

function handleAttachmentDeleted(attachmentId: string) {
  attachments.value = attachments.value.filter(item => item.id !== attachmentId)
}

async function handleSubmit(payload: ChallengeCreatePayload) {
  const current = challenge.value
  if (!current || !editable.value || busyAction.value) return

  busyAction.value = current.status
  pageError.value = null
  const updatePayload: ChallengeUpdatePayload = {
    title: payload.title,
    description: payload.description,
    business_process: payload.business_process,
    difficulty_level: payload.difficulty_level,
    modality: payload.modality,
    min_semester: payload.min_semester,
    economic_sector: payload.economic_sector,
    required_skills: payload.required_skills || [],
    knowledge_areas: payload.knowledge_areas || [],
    status: current.status,
  }

  try {
    const updated = await updateChallenge(current.id, updatePayload)
    challenge.value = updated
    toast.add({
      title: 'Cambios guardados',
      description: `${updated.title} fue actualizado correctamente.`,
      color: 'success',
      icon: 'i-lucide-check-circle',
    })
    await navigateTo('/challenges/manage')
  } catch (error: unknown) {
    pageError.value = extractApiErrorMessage(
      error,
      'No fue posible guardar los cambios del reto.',
    )
  } finally {
    busyAction.value = null
  }
}

onMounted(() => {
  window.addEventListener('beforeunload', preventUnload)
  void loadChallenge()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', preventUnload))
onBeforeRouteLeave(() => !busyAction.value)
</script>

<template>
  <main class="min-h-screen bg-canvas px-4 py-8 text-text-main sm:px-6 sm:py-12 lg:px-8">
    <div class="mx-auto max-w-[1320px] space-y-8">
      <header class="space-y-3">
        <NuxtLink
          to="/challenges/manage"
          class="inline-flex min-h-11 items-center font-bold text-text-muted underline-offset-4 hover:underline"
        >
          ← Volver a la gestión de retos
        </NuxtLink>
        <div class="inline-flex items-center gap-2 rounded-full border-2 border-neutral-900/30 bg-pastel-yellow px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-neutral-900 dark:border-neutral-600 dark:bg-pastel-yellow/25 dark:text-neutral-100">
          <span aria-hidden="true">✏️</span>
          <span>Edición empresarial</span>
        </div>
        <h1 class="text-3xl font-black uppercase tracking-tight sm:text-4xl lg:text-5xl">
          Editar reto
        </h1>
        <p class="max-w-2xl text-sm font-medium leading-relaxed text-text-muted sm:text-base">
          Actualiza la información funcional sin cambiar el estado actual del reto.
        </p>
      </header>

      <div
        v-if="pageError"
        role="alert"
        class="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-institutional-600 bg-institutional-50 p-5 font-bold text-institutional-700 dark:bg-institutional-950/40 dark:text-institutional-300"
      >
        <span>{{ pageError }}</span>
        <button
          v-if="!challenge || editable"
          type="button"
          class="min-h-11 rounded-xl bg-institutional-600 px-5 text-sm font-black text-white"
          @click="loadChallenge"
        >
          Reintentar
        </button>
      </div>

      <div v-if="loadingChallenge" role="status" class="flex items-center gap-3 rounded-3xl border-2 border-border-subtle bg-surface p-6 font-bold">
        <span class="size-5 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden="true" />
        Cargando información del reto…
      </div>

      <nav
        v-if="challenge && editable && !loadingChallenge"
        class="flex flex-wrap gap-2 rounded-2xl border-2 border-neutral-900 bg-surface p-2 dark:border-neutral-700"
        aria-label="Secciones de administración del reto"
      >
        <NuxtLink
          :to="`/challenges/${challenge.id}/edit`"
          data-testid="challenge-details-tab"
          class="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 py-2 text-sm font-black transition-colors"
          :class="activeSection === 'details' ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'text-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800'"
        >
          Información del reto
        </NuxtLink>
        <NuxtLink
          :to="{ path: `/challenges/${challenge.id}/edit`, query: { section: 'files' } }"
          data-testid="challenge-files-tab"
          class="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 py-2 text-sm font-black transition-colors"
          :class="activeSection === 'files' ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900' : 'text-text-muted hover:bg-neutral-100 dark:hover:bg-neutral-800'"
        >
          Archivos técnicos
        </NuxtLink>
      </nav>

      <ChallengeForm
        v-if="!loadingChallenge && activeSection === 'details' && initialData && editable"
        mode="edit"
        :initial-data="initialData"
        :busy-action="busyAction"
        @submit="handleSubmit"
      />

      <section
        v-else-if="!loadingChallenge && activeSection === 'files' && challenge && editable"
        data-testid="challenge-file-management"
        class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="rounded-3xl border-2 border-neutral-900 bg-surface p-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] sm:p-8 dark:border-neutral-700 dark:shadow-none">
          <p class="text-xs font-black uppercase tracking-[0.18em] text-institutional-600 dark:text-institutional-400">
            Carga empresarial
          </p>
          <h2 class="mt-2 text-2xl font-black">Subir archivo técnico</h2>
          <p class="mt-2 mb-6 text-sm font-medium text-text-muted">
            Adjunta documentos PDF o imágenes de hasta 10 MB. Los estudiantes podrán consultarlos desde el detalle público del reto.
          </p>
          <AttachmentUploader
            :challenge-id="challenge.id"
            :disabled="!!busyAction"
            @uploaded="handleAttachmentUploaded"
          />
        </div>

        <div class="rounded-3xl border-2 border-neutral-900 bg-surface p-6 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] sm:p-8 dark:border-neutral-700 dark:shadow-none">
          <AttachmentList
            :attachments="attachments"
            :challenge-id="challenge.id"
            :is-owner="true"
            @deleted="handleAttachmentDeleted"
          />
        </div>
      </section>
    </div>
  </main>
</template>
