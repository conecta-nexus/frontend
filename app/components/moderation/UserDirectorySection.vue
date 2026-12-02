<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ModerationUserItem, ModerationUserRole } from '~/types/moderation'

const props = withDefaults(
  defineProps<{
    users: ModerationUserItem[]
    totalCount: number
    currentPage: number
    totalPages: number
    loading?: boolean
    error?: string | null
    currentUserId?: string | null
  }>(),
  {
    loading: false,
    error: null,
    currentUserId: null,
  },
)

const emit = defineEmits<{
  search: [filters: { q: string; role: ModerationUserRole | ''; is_active: 'true' | 'false' | ''; page: number }]
  suspend: [user: ModerationUserItem]
}>()

const searchQuery = ref('')
const selectedRole = ref<ModerationUserRole | ''>('')
const selectedActive = ref<'true' | 'false' | ''>('')
const copiedUserId = ref<string | null>(null)
let searchDebounce: ReturnType<typeof setTimeout> | null = null

const hasActiveFilters = computed(() =>
  Boolean(searchQuery.value.trim() || selectedRole.value || selectedActive.value),
)

function emitSearch(page = 1) {
  emit('search', {
    q: searchQuery.value.trim(),
    role: selectedRole.value,
    is_active: selectedActive.value,
    page,
  })
}

function onSearchInput() {
  if (searchDebounce !== null) clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => {
    emitSearch(1)
  }, 300)
}

function clearFilters() {
  searchQuery.value = ''
  selectedRole.value = ''
  selectedActive.value = ''
  emitSearch(1)
}

function roleLabel(role: string): string {
  if (role === 'STUDENT') return 'Estudiante'
  if (role === 'COMPANY') return 'Empresa'
  if (role === 'ADMIN') return 'Admin'
  return role
}

function roleBadgeClass(role: string): string {
  if (role === 'COMPANY') return 'bg-pastel-lavender text-neutral-900'
  if (role === 'ADMIN') return 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
  return 'bg-pastel-mint text-neutral-900'
}

async function copyUserId(userId: string) {
  try {
    await navigator.clipboard.writeText(userId)
    copiedUserId.value = userId
    setTimeout(() => {
      if (copiedUserId.value === userId) copiedUserId.value = null
    }, 1800)
  } catch {
    // Clipboard unavailable in restricted context
  }
}
</script>

<template>
  <section
    aria-label="Directorio de usuarios para moderación"
    class="mb-8 rounded-3xl border-2 border-neutral-900 bg-surface p-6 shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-700 dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.1)]"
  >
    <div class="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
      <div>
        <h2 class="text-lg font-black tracking-tight text-text-main sm:text-xl">
          Directorio de usuarios
        </h2>
        <p class="mt-0.5 text-xs font-medium text-text-muted">
          Busca cuentas por nombre, razón social, correo, código estudiantil, NIT o UUID para suspender directamente sin copiar IDs.
        </p>
      </div>
      <span class="font-mono text-xs font-bold tabular-nums text-text-muted">
        {{ totalCount }} {{ totalCount === 1 ? 'cuenta' : 'cuentas' }}
      </span>
    </div>

    <div
      role="search"
      aria-label="Buscar usuarios para moderación"
      class="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
    >
      <div class="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2">
        <label
          for="moderation-user-search"
          class="text-xs font-black uppercase tracking-wider text-text-muted"
        >
          Buscar por nombre, correo, código, NIT o ID
        </label>
        <input
          id="moderation-user-search"
          v-model="searchQuery"
          type="search"
          placeholder="Ej. Mateo, Andes Cloud, 1152104, 901402101 o UUID..."
          class="w-full rounded-xl border-2 border-neutral-900 bg-neutral-50 px-3.5 py-2.5 text-xs font-semibold text-neutral-900 placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-institutional-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          @input="onSearchInput"
          @keydown.enter.prevent="emitSearch(1)"
        >
      </div>

      <div class="flex flex-col gap-1.5">
        <label
          for="moderation-user-role-filter"
          class="text-xs font-black uppercase tracking-wider text-text-muted"
        >
          Rol
        </label>
        <select
          id="moderation-user-role-filter"
          v-model="selectedRole"
          class="w-full rounded-xl border-2 border-neutral-900 bg-neutral-50 px-3 py-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-institutional-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
          @change="emitSearch(1)"
        >
          <option value="">
            Todos los roles
          </option>
          <option value="STUDENT">
            Estudiantes
          </option>
          <option value="COMPANY">
            Empresas
          </option>
          <option value="ADMIN">
            Administradores
          </option>
        </select>
      </div>

      <div class="flex flex-col gap-1.5">
        <label
          for="moderation-user-status-filter"
          class="text-xs font-black uppercase tracking-wider text-text-muted"
        >
          Estado
        </label>
        <div class="flex items-center gap-2">
          <select
            id="moderation-user-status-filter"
            v-model="selectedActive"
            class="w-full rounded-xl border-2 border-neutral-900 bg-neutral-50 px-3 py-2.5 text-xs font-semibold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-institutional-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
            @change="emitSearch(1)"
          >
            <option value="">
              Todos
            </option>
            <option value="true">
              Activos
            </option>
            <option value="false">
              Suspendidos
            </option>
          </select>
          <button
            type="button"
            class="shrink-0 rounded-xl border-2 border-neutral-900 bg-neutral-900 px-3.5 py-2.5 text-xs font-black text-white shadow-[2px_2px_0px_0px_rgba(188,0,23,1)] transition-transform hover:-translate-y-0.5 dark:border-neutral-600 dark:bg-neutral-100 dark:text-neutral-900"
            @click="emitSearch(1)"
          >
            Buscar
          </button>
          <button
            v-if="hasActiveFilters"
            type="button"
            class="shrink-0 rounded-xl border-2 border-neutral-900 bg-neutral-200 px-3 py-2.5 text-xs font-black text-neutral-900 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-100"
            @click="clearFilters"
          >
            Limpiar
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="error"
      role="alert"
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-institutional-500 bg-pastel-coral/50 p-4 text-xs font-bold text-neutral-900 dark:bg-rose-950/60 dark:text-rose-100"
    >
      <span>{{ error }}</span>
      <button
        type="button"
        class="rounded-xl border-2 border-neutral-900 bg-white px-3 py-1.5 text-xs font-black text-neutral-900"
        @click="emitSearch(currentPage)"
      >
        Reintentar
      </button>
    </div>

    <div
      v-else-if="loading && users.length === 0"
      class="rounded-2xl border-2 border-dashed border-neutral-300 p-8 text-center text-xs font-bold text-text-muted dark:border-neutral-700"
    >
      Cargando directorio de usuarios...
    </div>

    <div
      v-else-if="users.length === 0"
      class="rounded-2xl border-2 border-dashed border-neutral-300 p-8 text-center text-xs font-bold text-text-muted dark:border-neutral-700"
    >
      No se encontraron cuentas que coincidan con la búsqueda.
    </div>

    <div
      v-else
      class="overflow-x-auto rounded-2xl border-2 border-neutral-900 dark:border-neutral-700"
    >
      <table class="min-w-full divide-y-2 divide-neutral-900 text-left text-xs dark:divide-neutral-700">
        <thead class="bg-neutral-100 text-[11px] font-black uppercase tracking-wider text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
          <tr>
            <th scope="col" class="px-4 py-3">
              Usuario / Correo
            </th>
            <th scope="col" class="px-4 py-3">
              Rol
            </th>
            <th scope="col" class="px-4 py-3">
              Estado
            </th>
            <th scope="col" class="px-4 py-3">
              ID (UUID)
            </th>
            <th scope="col" class="px-4 py-3 text-right">
              Acción
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-neutral-200 bg-surface dark:divide-neutral-800">
          <tr
            v-for="user in users"
            :key="user.id"
            class="transition-colors hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40"
          >
            <td class="px-4 py-3">
              <div class="font-bold text-text-main">
                {{ user.display_name || (user.role === 'ADMIN' ? 'Administrador Institucional' : 'Sin perfil completado') }}
              </div>
              <div class="font-medium text-text-muted">
                {{ user.email }}
              </div>
              <div
                v-if="user.subtitle"
                class="mt-0.5 text-[11px] font-semibold text-text-muted"
              >
                {{ user.subtitle }}
              </div>
            </td>
            <td class="px-4 py-3">
              <span
                class="inline-flex rounded-full border-2 border-neutral-900 px-2.5 py-0.5 text-[11px] font-black"
                :class="roleBadgeClass(user.role)"
              >
                {{ roleLabel(user.role) }}
              </span>
            </td>
            <td class="px-4 py-3">
              <span
                v-if="user.is_active"
                class="inline-flex rounded-full border border-emerald-700 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-black text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200"
              >
                Activo
              </span>
              <span
                v-else
                class="inline-flex rounded-full border border-rose-700 bg-rose-100 px-2.5 py-0.5 text-[11px] font-black text-rose-900 dark:bg-rose-950/70 dark:text-rose-200"
              >
                Suspendido
              </span>
            </td>
            <td class="px-4 py-3">
              <div class="flex items-center gap-1.5">
                <code class="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[11px] text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200">
                  {{ user.id }}
                </code>
                <button
                  type="button"
                  class="rounded-lg border border-neutral-300 px-1.5 py-0.5 text-[10px] font-bold text-text-muted hover:border-neutral-900 hover:text-text-main dark:border-neutral-700"
                  @click="copyUserId(user.id)"
                >
                  {{ copiedUserId === user.id ? 'Copiado' : 'Copiar' }}
                </button>
              </div>
            </td>
            <td class="px-4 py-3 text-right">
              <button
                v-if="user.is_active"
                type="button"
                :disabled="user.id === currentUserId"
                :title="user.id === currentUserId ? 'No puedes suspender tu propia sesión activa' : 'Suspender esta cuenta'"
                class="rounded-xl border-2 border-neutral-900 bg-pastel-peach px-3 py-1.5 text-xs font-black text-neutral-900 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-600"
                @click="emit('suspend', user)"
              >
                {{ user.id === currentUserId ? 'Tu cuenta' : 'Suspender' }}
              </button>
              <span
                v-else
                class="text-[11px] font-bold text-text-muted"
              >
                Cuenta desactivada
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="totalCount > 0"
      class="mt-4 flex items-center justify-between gap-4 text-xs font-bold text-text-muted"
    >
      <span class="tabular-nums">
        Página {{ currentPage }} de {{ totalPages }}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          :disabled="currentPage <= 1 || loading"
          class="rounded-xl border-2 border-neutral-900 bg-surface px-3 py-1.5 text-xs font-black text-text-main shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700"
          @click="emitSearch(currentPage - 1)"
        >
          Anterior
        </button>
        <button
          type="button"
          :disabled="currentPage >= totalPages || loading"
          class="rounded-xl border-2 border-neutral-900 bg-surface px-3 py-1.5 text-xs font-black text-text-main shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] disabled:cursor-not-allowed disabled:opacity-40 dark:border-neutral-700"
          @click="emitSearch(currentPage + 1)"
        >
          Siguiente
        </button>
      </div>
    </div>
  </section>
</template>
