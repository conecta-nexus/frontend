export type ModerationActionType = 'CHALLENGE_SUSPEND' | 'USER_SUSPEND' | 'CONTENT_FLAG'

export type ModerationTargetType = 'CHALLENGE' | 'USER'

export type ModerationActorRole = 'ADMIN'

export interface AuditLogEntry {
  id: string
  actor_id: string
  actor_email: string
  actor_role: ModerationActorRole | string
  action_type: ModerationActionType | string
  target_id: string
  target_type: ModerationTargetType | string
  justification: string
  ip_address: string
  created_at: string
}

export interface AuditLogQueryFilters {
  page?: number
  page_size?: number
  action_type?: ModerationActionType | ''
  actor_id?: string
  start_date?: string
  end_date?: string
}

export interface PaginatedAuditLogResponse {
  count: number
  next: string | null
  previous: string | null
  results: AuditLogEntry[]
}

export interface SuspensionRequestPayload {
  justification: string
}

export interface SuspensionActionResponse {
  audit_log: AuditLogEntry
  target: Record<string, unknown>
}

export type ModerationUserRole = 'STUDENT' | 'COMPANY' | 'ADMIN'

export interface ModerationUserItem {
  id: string
  email: string
  role: ModerationUserRole | string
  is_active: boolean
  is_email_verified: boolean
  created_at: string
  display_name: string | null
  subtitle: string | null
}

export interface ModerationUserQueryFilters {
  q?: string
  role?: ModerationUserRole | ''
  is_active?: 'true' | 'false' | ''
  page?: number
  page_size?: number
}

export interface PaginatedModerationUserResponse {
  count: number
  page: number
  page_size: number
  total_pages: number
  results: ModerationUserItem[]
}
