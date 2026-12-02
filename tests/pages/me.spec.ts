import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import MePage from '~/pages/me.vue'
import type { StudentApplicationDetail, StudentApplicationListItem } from '~/types/application'

const fetchProfile = vi.fn()
const fetchConsent = vi.fn()
const updateStudentProfile = vi.fn()
const updateCompanyProfile = vi.fn()
const logout = vi.fn()
const fetchMyApplications = vi.fn<() => Promise<StudentApplicationListItem[]>>()
const fetchMyApplicationDetail = vi.fn<(id: string) => Promise<StudentApplicationDetail>>()
const cancelApplication = vi.fn()
const apiFetch = vi.fn()

const user = ref({ id: 'student-1', email: 'camila@ufps.edu.co', role: 'STUDENT' as const })
const userRole = ref<'STUDENT' | 'COMPANY' | 'ADMIN' | null>('STUDENT')
const isInitializing = ref(false)
const studentProfile = ref({
  id: 'profile-1',
  user_id: 'student-1',
  full_name: 'Camila Torres Test',
  student_code: '1152001',
  academic_program: 'Ingeniería de Sistemas',
  current_semester: 8,
  contact_email: 'camila@ufps.edu.co',
  contact_phone: '3001112233',
  technical_skills: ['FastAPI'],
  interest_areas: ['Nube'],
  bio: 'Estudiante de ingeniería.',
})
const companyProfile = ref(null)
const consent = ref({
  user_id: 'student-1',
  is_accepted: true,
  accepted_at: '2026-12-02T01:00:00Z',
  policy_version: 'v1.0',
})

const authState = {
  user,
  studentProfile,
  companyProfile,
  consent,
  userRole,
  isInitializing,
  fetchProfile,
  fetchConsent,
  updateStudentProfile,
  updateCompanyProfile,
  logout,
}

vi.mock('~/composables/useAuth', () => ({
  useAuth: () => authState,
}))

vi.mock('~/composables/useApplications', () => ({
  useApplications: () => ({
    fetchMyApplications,
    fetchMyApplicationDetail,
    cancelApplication,
  }),
}))

const NuxtLinkStub = {
  name: 'NuxtLink',
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

function mountMePage() {
  return mount(MePage, {
    global: {
      stubs: {
        NuxtLink: NuxtLinkStub,
      },
    },
  })
}

describe('/me student applications & match contact reveal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    userRole.value = 'STUDENT'
    vi.stubGlobal('definePageMeta', vi.fn())
    vi.stubGlobal('useHead', vi.fn())
    vi.stubGlobal('useAuth', () => authState)
    vi.stubGlobal('useApi', () => ({ apiFetch }))
    apiFetch.mockRejectedValue({ status: 404 })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders accepted application and revealed company contact card on /me', async () => {
    fetchMyApplications.mockResolvedValueOnce([
      {
        id: 'app-accepted-1',
        challenge_id: 'challenge-1',
        status: 'ACCEPTED',
        created_at: '2026-12-02T02:20:00Z',
        updated_at: '2026-12-02T02:26:00Z',
      },
    ])
    fetchMyApplicationDetail.mockResolvedValueOnce({
      id: 'app-accepted-1',
      student_id: 'student-1',
      challenge_id: 'challenge-1',
      motivation_letter: 'Tengo experiencia diseñando APIs en FastAPI y arquitectura cloud.',
      status: 'ACCEPTED',
      company_contact: {
        business_name: 'Innovatech Cúcuta SAS',
        name: 'Mateo Rojas',
        email: 'contacto@innovatech-e2e.co',
        phone: '3125550199',
      },
      created_at: '2026-12-02T02:20:00Z',
      updated_at: '2026-12-02T02:26:00Z',
    })

    const wrapper = mountMePage()
    await flushPromises()

    const section = wrapper.get('[data-testid="student-applications-section"]')
    expect(section.text()).toContain('Aceptada')
    expect(section.text()).toContain('Vinculación exitosa: contacto habilitado')
    expect(section.text()).toContain('Innovatech Cúcuta SAS')
    expect(section.text()).toContain('Responsable: Mateo Rojas')
    expect(section.text()).toContain('contacto@innovatech-e2e.co')
    expect(section.text()).toContain('3125550199')
  })

  it('allows cancelling a pending application from /me', async () => {
    fetchMyApplications.mockResolvedValueOnce([
      {
        id: 'app-pending-1',
        challenge_id: 'challenge-2',
        status: 'PENDING',
        created_at: '2026-12-02T02:20:00Z',
        updated_at: '2026-12-02T02:20:00Z',
      },
    ])
    fetchMyApplicationDetail.mockResolvedValueOnce({
      id: 'app-pending-1',
      student_id: 'student-1',
      challenge_id: 'challenge-2',
      motivation_letter: 'Postulación activa para un reto abierto en el catálogo.',
      status: 'PENDING',
      created_at: '2026-12-02T02:20:00Z',
      updated_at: '2026-12-02T02:20:00Z',
    })
    apiFetch.mockResolvedValueOnce({ title: 'Reto Analítica Urbana' })
    cancelApplication.mockResolvedValueOnce({
      id: 'app-pending-1',
      status: 'CANCELLED',
      updated_at: '2026-12-02T02:30:00Z',
    })

    const wrapper = mountMePage()
    await flushPromises()

    const section = wrapper.get('[data-testid="student-applications-section"]')
    expect(section.text()).toContain('Reto Analítica Urbana')
    expect(section.text()).toContain('Pendiente')

    const cancelBtn = section.findAll('button').find(b => b.text().includes('Cancelar postulación'))
    expect(cancelBtn).toBeDefined()
    await cancelBtn!.trigger('click')
    await flushPromises()

    expect(cancelApplication).toHaveBeenCalledWith('app-pending-1')
    expect(section.text()).toContain('Cancelada')
  })

  it('renders the admin moderation console shortcut when authenticated as ADMIN', async () => {
    userRole.value = 'ADMIN'
    const wrapper = mountMePage()
    await flushPromises()

    const adminCard = wrapper.get('[data-testid="admin-console-card"]')
    expect(adminCard.text()).toContain('Consola de Moderación y Auditoría')
    expect(adminCard.find('a[href="/moderation"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="student-applications-section"]').exists()).toBe(false)
  })
})
