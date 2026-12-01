import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import CandidateReviewDrawer from '~/components/applications/CandidateReviewDrawer.vue'
import type { CompanyApplicationItem } from '~/types/application'

const applications = ref<CompanyApplicationItem[]>([])
const loadingApplications = ref(false)
const decisionSubmitting = ref(false)
const fetchChallengeApplications = vi.fn()
const fetchApplicationReview = vi.fn()
const acceptApplication = vi.fn()
const rejectApplication = vi.fn()
const addToast = vi.fn()

vi.mock('~/composables/useApplications', async () => {
  const actual = await vi.importActual<typeof import('~/composables/useApplications')>(
    '~/composables/useApplications',
  )
  return {
    ...actual,
    useApplications: () => ({
      applications,
      loadingApplications,
      decisionSubmitting,
      fetchChallengeApplications,
      fetchApplicationReview,
      acceptApplication,
      rejectApplication,
    }),
  }
})

const USlideoverStub = {
  name: 'USlideover',
  props: ['open', 'title', 'description', 'side'],
  emits: ['update:open'],
  template: `
    <aside v-if="open" data-testid="slideover-root">
      <h2>{{ title }}</h2>
      <p>{{ description }}</p>
      <slot name="body" />
    </aside>
  `,
}

const UModalStub = {
  name: 'UModal',
  props: ['open', 'title', 'description', 'dismissible', 'close'],
  emits: ['update:open'],
  template: `
    <section v-if="open" role="dialog" :aria-label="title">
      <slot name="body" />
      <slot name="footer" />
    </section>
  `,
}

const UTextareaStub = {
  name: 'UTextarea',
  inheritAttrs: false,
  props: ['modelValue', 'disabled'],
  emits: ['update:modelValue'],
  template: `
    <textarea
      v-bind="$attrs"
      :value="modelValue"
      :disabled="disabled"
      @input="$emit('update:modelValue', $event.target.value)"
    />
  `,
}

function makeCandidate(overrides: Partial<CompanyApplicationItem> = {}): CompanyApplicationItem {
  return {
    id: 'app-1',
    student_id: 'stu-1',
    challenge_id: 'ch-1',
    motivation_letter: 'Propuesta detallada con conocimientos en arquitectura limpia y Django.',
    status: 'PENDING',
    student_profile: {
      full_name: 'Mateo Rivera',
      academic_program: 'Ingeniería de Sistemas',
      current_semester: 8,
      technical_skills: ['Django', 'PostgreSQL'],
      interest_areas: ['Backend'],
    },
    created_at: '2026-11-29T10:00:00Z',
    updated_at: '2026-11-29T10:00:00Z',
    ...overrides,
  }
}

describe('CandidateReviewDrawer', () => {
  beforeEach(() => {
    applications.value = []
    loadingApplications.value = false
    decisionSubmitting.value = false
    addToast.mockReset()
    vi.stubGlobal('useToast', () => ({ add: addToast }))

    const candidate = makeCandidate()
    fetchChallengeApplications.mockReset().mockImplementation(async () => {
      applications.value = [candidate]
      return applications.value
    })
    fetchApplicationReview.mockReset().mockResolvedValue(candidate)
    acceptApplication.mockReset().mockImplementation(async (id: string) => {
      const updated: CompanyApplicationItem = {
        ...candidate,
        id,
        status: 'ACCEPTED',
        contacts: {
          student: {
            contact_name: 'Mateo Rivera',
            email: 'mateo@ufps.edu.co',
            phone: '+57 3001112233',
          },
        },
      }
      applications.value = [updated]
      return {
        ...updated,
        challenge_status: 'IN_PROGRESS',
        contact_reveal: updated.contacts,
      }
    })
    rejectApplication.mockReset().mockImplementation(async (id: string, reason: string) => {
      applications.value = [{
        ...candidate,
        id,
        status: 'REJECTED',
        feedback_reason: reason,
      }]
      return applications.value[0]
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it('displays student profile details and opens confirmation modal before accepting', async () => {
    const wrapper = mount(CandidateReviewDrawer, {
      props: {
        challenge: { id: 'ch-1', title: 'Sistema de analítica', status: 'OPEN' },
        isOpen: false,
      },
      global: {
        stubs: {
          USlideover: USlideoverStub,
          UModal: UModalStub,
          UTextarea: UTextareaStub,
        },
      },
    })

    await wrapper.setProps({ isOpen: true })
    await flushPromises()

    expect(fetchChallengeApplications).toHaveBeenCalledWith('ch-1')
    expect(wrapper.get('[data-testid="candidate-review-detail"]').text()).toContain('Mateo Rivera')
    expect(wrapper.get('[data-testid="candidate-review-detail"]').text()).toContain('Django')
    expect(wrapper.get('[data-testid="candidate-motivation-letter"]').text()).toContain('arquitectura limpia')

    await wrapper.get('[data-testid="accept-candidate-button"]').trigger('click')
    const confirmDialog = wrapper.get('[role="dialog"]')
    expect(confirmDialog.text()).toContain('IN PROGRESS')

    await wrapper.get('[data-testid="confirm-accept-button"]').trigger('click')
    await flushPromises()

    expect(acceptApplication).toHaveBeenCalledWith('app-1')
    expect(wrapper.get('[data-testid="selected-candidate-status-pill"]').text()).toBe('Aceptada')
    expect(wrapper.text()).toContain('mateo@ufps.edu.co')
    expect(wrapper.emitted('accepted')?.[0]?.[0]).toEqual({
      challengeId: 'ch-1',
      applicationId: 'app-1',
      challengeStatus: 'IN_PROGRESS',
    })
  })

  it('rejects a candidate via ApplicationRejectModal and updates status immediately', async () => {
    const wrapper = mount(CandidateReviewDrawer, {
      props: {
        challenge: { id: 'ch-1', title: 'Sistema de analítica', status: 'OPEN' },
        isOpen: false,
      },
      global: {
        stubs: {
          USlideover: USlideoverStub,
          UModal: UModalStub,
          UTextarea: UTextareaStub,
        },
      },
    })

    await wrapper.setProps({ isOpen: true })
    await flushPromises()

    await wrapper.get('[data-testid="reject-candidate-button"]').trigger('click')
    await wrapper.get('textarea').setValue('Falta experiencia en modelado relacional avanzado.')
    await wrapper.get('#application-reject-form').trigger('submit')
    await flushPromises()

    expect(rejectApplication).toHaveBeenCalledWith(
      'app-1',
      'Falta experiencia en modelado relacional avanzado.',
    )
    expect(wrapper.get('[data-testid="selected-candidate-status-pill"]').text()).toBe('Rechazada')
    expect(wrapper.emitted('rejected')?.[0]?.[0]).toEqual({
      challengeId: 'ch-1',
      applicationId: 'app-1',
    })
  })

  it('updates the selected candidate detail when switching status filter tabs', async () => {
    const pendingCandidate = makeCandidate({
      id: 'app-pending',
      student_profile: { full_name: 'Mateo Rivera', current_semester: 8 },
    })
    const rejectedCandidate = makeCandidate({
      id: 'app-rejected',
      status: 'REJECTED',
      feedback_reason: 'Perfil orientado a otro stack técnico.',
      student_profile: { full_name: 'Laura Gómez', current_semester: 9 },
    })
    fetchChallengeApplications.mockReset().mockImplementation(async () => {
      applications.value = [pendingCandidate, rejectedCandidate]
      return applications.value
    })

    const wrapper = mount(CandidateReviewDrawer, {
      props: {
        challenge: { id: 'ch-1', title: 'Sistema de analítica', status: 'OPEN' },
        isOpen: false,
      },
      global: {
        stubs: {
          USlideover: USlideoverStub,
          UModal: UModalStub,
          UTextarea: UTextareaStub,
        },
      },
    })

    await wrapper.setProps({ isOpen: true })
    await flushPromises()
    expect(wrapper.get('[data-testid="candidate-review-detail"]').text()).toContain('Mateo Rivera')

    const rejectedTab = wrapper
      .findAll('[role="tab"]')
      .find(tab => tab.text().includes('Rechazadas'))
    await rejectedTab?.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="candidate-review-detail"]').text()).toContain('Laura Gómez')
    expect(wrapper.get('[data-testid="selected-candidate-status-pill"]').text()).toBe('Rechazada')
  })
})
