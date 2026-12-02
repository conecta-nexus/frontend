/**
 * Conecta Nexus — Challenge Domain TypeScript Interfaces and Types
 * Aligned with Challenge Backend Models (FastAPI / SQLAlchemy Async) and ADR-002
 */

export type DifficultyLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'

export type Modality = 'REMOTE' | 'HYBRID' | 'ON_SITE'

export type InitialChallengeStatus = 'DRAFT' | 'OPEN'

export type ChallengeStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'CLOSED'
  | 'CANCELLED'

export type AllowedMimeType =
  | 'application/pdf'
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024 // 10MB
export const ALLOWED_ATTACHMENT_MIME_TYPES: AllowedMimeType[] = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]

/**
 * File attachment associated with a challenge
 */
export interface ChallengeAttachment {
  id: string
  challenge_id: string
  file_name: string
  file_size_bytes: number
  mime_type: AllowedMimeType | string
  storage_path?: string
  uploaded_by?: string
  download_url?: string
  created_at: string
}

/**
 * Complete representation of a Challenge entity
 */
export interface Challenge {
  id: string
  company_id: string
  title: string
  description: string
  business_process: string
  status: ChallengeStatus
  difficulty_level: DifficultyLevel
  modality: Modality
  min_semester: number
  economic_sector: string
  required_skills: string[]
  knowledge_areas: string[]
  attachments?: ChallengeAttachment[]
  created_at: string
  updated_at: string
}

/**
 * Discovery card returned by the public catalog listing.
 */
export interface ChallengeCatalogItem extends Pick<Challenge,
  'id' | 'company_id' | 'title' | 'difficulty_level' | 'modality' | 'min_semester' |
  'economic_sector' | 'required_skills' | 'knowledge_areas' | 'created_at'> {
  description_snippet: string
  company_name?: string | null
}

/**
 * Privacy-safe challenge detail returned by the public catalog endpoint.
 * Corporate contact channels are intentionally absent from this projection.
 */
export interface PublicChallengeDetail extends Challenge {
  company_name?: string
  attachments: ChallengeAttachment[]
}

/**
 * Payload required to create a new challenge (HU-06)
 */
export interface ChallengeCreatePayload {
  title: string
  description: string
  business_process: string
  difficulty_level: DifficultyLevel
  modality: Modality
  min_semester: number
  economic_sector: string
  required_skills?: string[]
  knowledge_areas?: string[]
  status?: InitialChallengeStatus
}

/**
 * Payload for partial challenge updates (HU-06 / HU-08)
 */
export interface ChallengeUpdatePayload {
  title?: string
  description?: string
  business_process?: string
  difficulty_level?: DifficultyLevel
  modality?: Modality
  min_semester?: number
  economic_sector?: string
  required_skills?: string[]
  knowledge_areas?: string[]
  status?: InitialChallengeStatus
}

/**
 * Payload for voluntary challenge closure with mandatory reason (HU-08)
 */
export interface ChallengeClosePayload {
  closure_reason: string
}

/**
 * Audit log recording challenge closure and justification
 */
export interface ChallengeClosureLog {
  id: string
  challenge_id: string
  closed_by: string
  justification: string
  created_at: string
}

/**
 * Multi-criteria filter and pagination options for public catalog (HU-09, HU-10)
 */
export interface ChallengeCatalogFilter {
  q?: string
  economic_sector?: string
  sector?: string
  modality?: Modality
  difficulty_level?: DifficultyLevel
  difficulty?: DifficultyLevel
  skill?: string
  knowledge_area?: string
  min_semester?: number
  page?: number
  limit?: number
  page_size?: number
}

/**
 * Generic paginated response wrapper from API
 */
export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  limit: number
  pages: number
}

/**
 * Ephemeral signed download response
 */
export interface AttachmentDownloadResponse {
  download_url: string
  expires_in_seconds?: number
  file_name?: string
}

/**
 * Metadata provided when catalog filter yields 0 matches
 */
export interface ChallengeEmptyStateMetadata {
  code?: string
  message?: string
  query_params?: {
    q?: string
    sector?: string
    economic_sector?: string
    modality?: Modality
    difficulty?: DifficultyLevel
    difficulty_level?: DifficultyLevel
    skill?: string | string[]
    skills?: string[]
    knowledge_area?: string | string[]
    knowledge_areas?: string[]
    min_semester?: number
  }
  suggested_reset?: boolean
  total_active_challenges?: number
}

export interface ChallengeCatalogResponse extends PaginatedResponse<ChallengeCatalogItem> {
  empty_state?: ChallengeEmptyStateMetadata | null
}
