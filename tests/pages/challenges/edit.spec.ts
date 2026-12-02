import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import EditChallengePage from '~/pages/challenges/[id]/edit.vue'
import type { Challenge, ChallengeCreatePayload } from '~/types/challenge'

const getChallenge = vi.fn()
const updateChallenge = vi.fn()
const getChallengeAttachments = vi.fn()
const navigateTo = vi.fn()
const addToast = vi.fn()
const userRole = ref<'COMPANY' | 'STUDENT'>('COMPANY')
const route = reactive({
  params: { id: 'challenge-1' },
  query: {} as Record<string, string>,
})

vi.mock('~/composables/useChallenges', () => ({
  useChallenges: () => ({ getChallenge, updateChallenge, getChallengeAttachments }),
}))
vi.mock('~/composables/useAuth', () => ({
  useAuth: () => ({ userRole }),
}))

const challenge: Challenge = {
  id: 'challenge-1',
  company_id: 'company-1',
  title: 'Automatización de inventarios',
  description: 'Descripción suficientemente extensa para el formulario.',
  business_process: 'Gestión logística',
  status: 'OPEN',
  difficulty_level: 'INTERMEDIATE',
  modality: 'HYBRID',
  min_semester: 7,
  economic_sector: 'Comercio',
  required_skills: ['Vue'],
  knowledge_areas: ['Logística'],
  attachments: [{
    id: 'attachment-1',
    challenge_id: 'challenge-1',
    file_name: 'contexto.pdf',
    file_size_bytes: 2048,
    mime_type: 'application/pdf',
    created_at: '2026-11-12T12:00:00Z',
  }],
  created_at: '2026-11-12T12:00:00Z',
  updated_at: '2026-11-12T12:00:00Z',
}

const edited: ChallengeCreatePayload = {
  title: 'Automatización de inventarios actualizada',
  description: challenge.description,
  business_process: challenge.business_process,
  status: 'DRAFT',
  difficulty_level: challenge.difficulty_level,
  modality: challenge.modality,
  min_semester: challenge.min_semester,
  economic_sector: challenge.economic_sector,
  required_skills: challenge.required_skills,
  knowledge_areas: challenge.knowledge_areas,
}

function mountPage() {
  return mount(EditChallengePage, {
    attachTo: document.body,
    global: {
      stubs: {
        NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        ChallengeForm: {
          name: 'ChallengeForm',
          props: ['mode', 'initialData', 'busyAction'],
          emits: ['submit'],
          template: '<button data-testid="submit" @click="$emit(\'submit\', initialData)">Submit</button>',
        },
        AttachmentUploader: {
          name: 'AttachmentUploader',
          props: ['challengeId', 'disabled'],
          emits: ['uploaded'],
          template: '<button data-testid="upload-file" @click="$emit(\'uploaded\', { id: \'attachment-2\', challenge_id: challengeId, file_name: \'nuevo.pdf\', file_size_bytes: 1024, mime_type: \'application/pdf\', created_at: \'2026-11-30T12:00:00Z\' })">Upload</button>',
        },
        AttachmentList: {
          name: 'AttachmentList',
          props: ['attachments', 'challengeId', 'isOwner'],
          emits: ['deleted'],
          template: '<div data-testid="attachment-list"><span v-for="item in attachments" :key="item.id">{{ item.file_name }}</span><button data-testid="delete-file" @click="$emit(\'deleted\', attachments[0]?.id)">Delete</button></div>',
        },
      },
    },
  })
}

describe('edit company challenge page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    userRole.value = 'COMPANY'
    route.params.id = 'challenge-1'
    route.query = {}
    getChallenge.mockResolvedValue(challenge)
    getChallengeAttachments.mockResolvedValue(challenge.attachments)
    updateChallenge.mockResolvedValue({ ...challenge, title: edited.title })
    vi.stubGlobal('definePageMeta', vi.fn())
    vi.stubGlobal('useSeoMeta', vi.fn())
    vi.stubGlobal('useRoute', () => route)
    vi.stubGlobal('useToast', () => ({ add: addToast }))
    vi.stubGlobal('navigateTo', navigateTo)
    vi.stubGlobal('onBeforeRouteLeave', vi.fn())
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('loads the owned challenge and pre-fills the edit form', async () => {
    const wrapper = mountPage()
    await flushPromises()

    expect(getChallenge).toHaveBeenCalledExactlyOnceWith('challenge-1')
    const form = wrapper.getComponent({ name: 'ChallengeForm' })
    expect(form.props('mode')).toBe('edit')
    expect(form.props('initialData')).toEqual(expect.objectContaining({
      title: challenge.title,
      status: 'OPEN',
      required_skills: ['Vue'],
    }))
  })

  it('updates the challenge without allowing the form to change its current status', async () => {
    const wrapper = mountPage()
    await flushPromises()
    wrapper.getComponent({ name: 'ChallengeForm' }).vm.$emit('submit', edited)
    await flushPromises()

    expect(updateChallenge).toHaveBeenCalledExactlyOnceWith('challenge-1', expect.objectContaining({
      title: edited.title,
      status: 'OPEN',
    }))
    expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Cambios guardados' }))
    expect(navigateTo).toHaveBeenCalledWith('/challenges/manage')
  })

  it('opens the company file manager and keeps the attachment list synchronized', async () => {
    route.query = { section: 'files' }
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'ChallengeForm' }).exists()).toBe(false)
    expect(wrapper.get('[data-testid="challenge-file-management"]').exists()).toBe(true)
    expect(wrapper.getComponent({ name: 'AttachmentUploader' }).props('challengeId')).toBe('challenge-1')
    expect(wrapper.getComponent({ name: 'AttachmentList' }).props('isOwner')).toBe(true)
    expect(wrapper.get('[data-testid="attachment-list"]').text()).toContain('contexto.pdf')

    await wrapper.get('[data-testid="upload-file"]').trigger('click')
    expect(wrapper.get('[data-testid="attachment-list"]').text()).toContain('nuevo.pdf')

    await wrapper.get('[data-testid="delete-file"]').trigger('click')
    expect(wrapper.get('[data-testid="attachment-list"]').text()).not.toContain('contexto.pdf')
  })

  it('shows a retryable error when the challenge cannot be loaded', async () => {
    getChallenge.mockRejectedValueOnce({ status: 404, data: { detail: 'Challenge not found' } })
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.get('[role=alert]').text()).toContain('Challenge not found')
    expect(wrapper.findComponent({ name: 'ChallengeForm' }).exists()).toBe(false)
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(getChallenge).toHaveBeenCalledTimes(2)
  })

  it('blocks editing for challenges whose state is locked by the backend', async () => {
    getChallenge.mockResolvedValueOnce({ ...challenge, status: 'CLOSED' })
    const wrapper = mountPage()
    await flushPromises()

    expect(wrapper.get('[role=alert]').text()).toContain('CLOSED')
    expect(wrapper.findComponent({ name: 'ChallengeForm' }).exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })
})
