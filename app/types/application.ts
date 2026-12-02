import type { MatchContactDetails } from '~/components/applications/MatchContactCard.vue'

export type ApplicationStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'

export interface StudentPublicProfileSummary {
  id?: string
  user_id?: string
  full_name?: string | null
  student_code?: string | null
  academic_program?: string | null
  current_semester?: number | null
  completed_courses?: string[]
  technical_skills?: string[]
  interest_areas?: string[]
  bio?: string | null
  is_profile_complete?: boolean
}

export interface ReciprocalContactChannel extends MatchContactDetails {
  contact_name?: string | null
}

export interface ReciprocalContactsPayload {
  student?: ReciprocalContactChannel | null
  company?: ReciprocalContactChannel | null
}

export interface CompanyApplicationItem {
  id: string
  student_id: string
  challenge_id: string
  motivation_letter: string
  status: ApplicationStatus | string
  feedback_reason?: string | null
  student_profile?: StudentPublicProfileSummary
  contacts?: ReciprocalContactsPayload | null
  created_at: string
  updated_at: string
}

export interface ApplicationAcceptResponse {
  id: string
  student_id: string
  challenge_id: string
  motivation_letter: string
  status: ApplicationStatus | string
  challenge_status?: string
  contact_reveal?: ReciprocalContactsPayload
  created_at: string
  updated_at: string
}

export interface StudentApplicationListItem {
  id: string
  challenge_id: string
  status: ApplicationStatus | string
  created_at: string
  updated_at: string
}

export interface StudentApplicationDetail extends StudentApplicationListItem {
  student_id: string
  challenge_title?: string | null
  motivation_letter: string
  feedback_reason?: string | null
  company_contact?: ReciprocalContactChannel | null
}
