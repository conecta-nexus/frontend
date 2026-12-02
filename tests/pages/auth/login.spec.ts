import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import LoginPage from '~/pages/auth/login.vue'

const loginMock = vi.fn()
const navigateToMock = vi.fn()
const userRole = ref<'STUDENT' | 'COMPANY' | 'ADMIN' | null>(null)
const route = reactive<{ query: Record<string, string> }>({ query: {} })

vi.mock('~/composables/useAuth', () => ({
  useAuth: () => ({
    login: loginMock,
    userRole,
  }),
}))

const NuxtLinkStub = {
  name: 'NuxtLink',
  props: ['to'],
  template: '<a :href="to"><slot /></a>',
}

describe('/auth/login page', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    userRole.value = null
    route.query = {}
    vi.stubGlobal('useHead', vi.fn())
    vi.stubGlobal('useRoute', () => route)
    vi.stubGlobal('useAuth', () => ({ login: loginMock, userRole }))
    vi.stubGlobal('navigateTo', navigateToMock)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('renders Student, Company, and Admin role tabs and preselects Admin via ?role=admin', async () => {
    route.query = { role: 'admin' }
    const wrapper = mount(LoginPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    expect(wrapper.get('#tab-login-student').attributes('aria-selected')).toBe('false')
    expect(wrapper.get('#tab-login-company').attributes('aria-selected')).toBe('false')
    expect(wrapper.get('#tab-login-admin').attributes('aria-selected')).toBe('true')
    expect(wrapper.text()).toContain('Correo Administrador UFPS')
    expect(wrapper.get('button[type="submit"]').text()).toContain('Iniciar Sesión como Administrador')
  })

  it('redirects ADMIN accounts to /moderation after successful login', async () => {
    loginMock.mockImplementation(async () => {
      userRole.value = 'ADMIN'
      return { access_token: 'jwt', refresh_token: 'rt' }
    })

    const wrapper = mount(LoginPage, {
      global: { stubs: { NuxtLink: NuxtLinkStub } },
    })

    await wrapper.get('#tab-login-admin').trigger('click')
    await wrapper.get('#login-email').setValue('admin.moderacion@ufps.edu.co')
    await wrapper.get('#login-password').setValue('ConectaAdmin2026!')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    await vi.advanceTimersByTimeAsync(650)

    expect(loginMock).toHaveBeenCalledWith({
      email: 'admin.moderacion@ufps.edu.co',
      password: 'ConectaAdmin2026!',
    })
    expect(navigateToMock).toHaveBeenCalledWith('/moderation')
  })
})
