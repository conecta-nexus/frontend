import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ApplicationRejectModal from '~/components/applications/ApplicationRejectModal.vue'
import type { CompanyApplicationItem } from '~/types/application'

const rejectApplication = vi.fn()
const addToast = vi.fn()

vi.mock('~/composables/useApplications', async () => {
  const actual = await vi.importActual<typeof import('~/composables/useApplications')>(
    '~/composables/useApplications',
  )
  return {
    ...actual,
    useApplications: () => ({
      rejectApplication,
    }),
  }
})

const sampleApplication: CompanyApplicationItem = {
  id: 'app-1',
  student_id: 'stu-1',
  challenge_id: 'ch-1',
  motivation_letter: 'Carta de motivación extensa con más de cincuenta caracteres de detalle.',
  status: 'PENDING',
  student_profile: {
    full_name: 'Sofía Martínez',
    current_semester: 8,
    technical_skills: ['TypeScript', 'Vue'],
  },
  created_at: '2026-11-28T10:00:00Z',
  updated_at: '2026-11-28T10:00:00Z',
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

function mountModal(isOpen = true) {
  return mount(ApplicationRejectModal, {
    props: {
      application: sampleApplication,
      isOpen,
    },
    global: {
      stubs: {
        UModal: UModalStub,
        UTextarea: UTextareaStub,
      },
    },
  })
}

describe('ApplicationRejectModal', () => {
  beforeEach(() => {
    addToast.mockReset()
    vi.stubGlobal('useToast', () => ({ add: addToast }))
    rejectApplication.mockReset().mockResolvedValue({
      ...sampleApplication,
      status: 'REJECTED',
      feedback_reason: 'Buscamos experiencia práctica adicional en pipelines de datos.',
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it('keeps confirmation disabled until 15 non-whitespace characters are entered', async () => {
    const wrapper = mountModal()
    const submitBtn = wrapper.get('[data-testid="confirm-reject-button"]')
    const counter = wrapper.get('[data-testid="reject-character-counter"]')

    expect(counter.text()).toContain('0 / 15 caracteres mínimos')
    expect((submitBtn.element as HTMLButtonElement).disabled).toBe(true)

    await wrapper.get('textarea').setValue('   Muy corto   ')
    expect(counter.text()).toContain('9 / 15 caracteres mínimos')
    expect((submitBtn.element as HTMLButtonElement).disabled).toBe(true)

    await wrapper.get('textarea').setValue('Necesitamos experiencia adicional en SQL avanzado.')
    expect((submitBtn.element as HTMLButtonElement).disabled).toBe(false)
  })

  it('submits rejection reason and emits rejected cleanly', async () => {
    const wrapper = mountModal()
    const reason = 'Necesitamos experiencia adicional en SQL avanzado.'

    await wrapper.get('textarea').setValue(reason)
    await wrapper.get('#application-reject-form').trigger('submit')
    await flushPromises()

    expect(rejectApplication).toHaveBeenCalledWith('app-1', reason)
    expect(wrapper.emitted('rejected')?.[0]?.[0]).toEqual({
      applicationId: 'app-1',
      feedback_reason: 'Buscamos experiencia práctica adicional en pipelines de datos.',
    })
    expect(wrapper.emitted('update:isOpen')?.[0]).toEqual([false])
    expect(addToast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Postulación rechazada',
      color: 'success',
    }))
  })
})
