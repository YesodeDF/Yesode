export interface ClientCompanyRecord {
  id: number;
  name: string;
  legal_name: string | null;
  domain: string | null;
  segment: string | null;
  lifecycle_stage: string;
  client_since: string | null;
  notes: string;
}

export interface ClientContactItem {
  id: number;
  name: string;
  email_normalized: string | null;
  phone: string | null;
  role_title: string | null;
}

export interface ClientContractItem {
  id: number;
  title: string;
  contract_value: string;
  currency: string;
  status: string;
  start_date: string | null;
}

export interface ClientProjectItem {
  id: number;
  name: string;
  status: string;
  priority: string;
  target_end_date: string | null;
}

export interface ClientMeetingItem {
  id: number;
  project_id: number | null;
  title: string;
  starts_at: string;
  status: string;
  meeting_link: string | null;
  is_client_visible: boolean;
}

export interface ClientReceivableItem {
  id: number;
  description: string;
  expected_amount: string;
  received_amount: string;
  currency: string;
  due_date: string;
  status: string;
  is_client_visible: boolean;
}

export interface ClientNoteItem {
  id: number;
  kind: string;
  title: string;
  body: string;
  actor_email: string | null;
  created_at: string;
}

export interface ClientReportItem {
  id: number;
  project_id: number | null;
  project_name: string | null;
  report_type: string;
  health_status: 'on_track' | 'attention' | 'critical';
  period_label: string;
  title: string;
  summary: string;
  highlights: string;
  risks: string;
  next_steps: string;
  author_email: string;
  created_at: string;
}

export interface ClientDecisionItem {
  id: number;
  project_id: number | null;
  project_name: string | null;
  category: string;
  status: 'proposed' | 'approved' | 'superseded' | 'cancelled';
  title: string;
  context: string;
  decision_text: string;
  impact: string;
  decided_by: string;
  decided_at: string;
  created_by_email: string;
}

export interface ClientPortalMember {
  id: number;
  email: string;
  full_name: string;
  role: string;
  status: 'active' | 'suspended' | 'revoked';
  last_login_at: string | null;
}

export interface ClientPortalInvitation {
  id: number;
  email: string;
  full_name: string;
  role: string;
  status: string;
  expires_at: string;
}

export interface ClientPortalRequestItem {
  id: number;
  category: string;
  title: string;
  external_status: string;
  created_by_email: string;
  linked_task_id: number | null;
}

export interface ClientPortalFeedbackItem {
  id: number;
  project_name: string | null;
  author_email: string;
  category: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface ClientDetailPayload {
  company: ClientCompanyRecord;
  contacts: ClientContactItem[];
  contracts: ClientContractItem[];
  projects: ClientProjectItem[];
  meetings: ClientMeetingItem[];
  receivables: ClientReceivableItem[];
  notes: ClientNoteItem[];
  reports: ClientReportItem[];
  decisions: ClientDecisionItem[];
  portal: {
    members: ClientPortalMember[];
    invitations: ClientPortalInvitation[];
    projectAccess: Array<{
      project_id: number;
      is_enabled: boolean;
      public_name: string;
      public_summary: string;
    }>;
    requests: ClientPortalRequestItem[];
    feedbacks: ClientPortalFeedbackItem[];
  };
}
