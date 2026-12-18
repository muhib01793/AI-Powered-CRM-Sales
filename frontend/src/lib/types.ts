// Shared types that mirror the backend API responses.

export type Role = 'ADMIN' | 'SALES_REP';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED' | 'LOST';
export type LeadPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type LeadSource = 'WEBSITE' | 'REFERRAL' | 'SOCIAL_MEDIA' | 'OTHER';
export type DealStage =
  | 'NEW_OPPORTUNITY'
  | 'IN_DISCUSSION'
  | 'PROPOSAL'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST';
export type TaskStatus = 'PENDING' | 'COMPLETED' | 'CANCELLED';
export type ActivityType = 'NOTE' | 'CALL' | 'EMAIL' | 'MEETING';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface UserRecord extends AuthUser {
  isActive: boolean;
  createdAt: string;
}

export interface PageMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface NamedRef {
  id: string;
  name: string;
}

export interface Company {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  _count?: { contacts: number; leads: number; deals: number };
  contacts?: Contact[];
  leads?: { id: string; name: string; status: LeadStatus }[];
  deals?: { id: string; title: string; value: string; stage: DealStage }[];
}

export interface Contact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  companyId: string | null;
  company?: NamedRef | null;
  leads?: { id: string; name: string; status: LeadStatus }[];
  deals?: { id: string; title: string; value: string; stage: DealStage }[];
}

export interface Lead {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: LeadSource;
  status: LeadStatus;
  priority: LeadPriority;
  notes: string | null;
  ownerId: string;
  companyId: string | null;
  contactId: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  owner?: NamedRef;
  company?: NamedRef | null;
  contact?: NamedRef | null;
  deals?: Deal[];
  tasks?: Task[];
  activities?: Activity[];
}

export interface Deal {
  id: string;
  title: string;
  value: string;
  stage: DealStage;
  expectedCloseDate: string | null;
  closedAt: string | null;
  leadId: string;
  companyId: string | null;
  contactId: string | null;
  ownerId: string;
  lead?: NamedRef;
  company?: NamedRef | null;
  contact?: NamedRef | null;
  owner?: NamedRef;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  dueDate: string;
  status: TaskStatus;
  completedAt: string | null;
  assigneeId: string;
  leadId: string | null;
  dealId: string | null;
  contactId: string | null;
  assignee?: NamedRef;
  lead?: NamedRef | null;
  deal?: { id: string; title: string } | null;
}

export interface Activity {
  id: string;
  type: ActivityType;
  body: string;
  createdAt: string;
  author?: NamedRef;
  lead?: NamedRef | null;
}

export interface LeadScore {
  score: number;
  likelihood: 'high' | 'medium' | 'low';
  factors: { label: string; points: number }[];
}

export interface AiMeta {
  source: 'openai' | 'fallback';
  model: string | null;
  generatedAt: string;
}

export interface SummaryResult extends AiMeta {
  content: string;
}

export interface EmailDraftResult extends AiMeta {
  subject: string;
  body: string;
}

export interface DashboardSummary {
  range: { from: string; to: string };
  leads: { total: number; byStatus: Record<LeadStatus, number> };
  pipeline: { openDeals: number; openValue: number; wonDeals: number; wonValue: number };
  tasks: {
    pending: number;
    overdue: number;
    upcoming: { id: string; title: string; dueDate: string; lead: NamedRef | null }[];
  };
  representatives: {
    userId: string;
    name: string;
    role: Role;
    leads: number;
    openDeals: number;
    wonValue: number;
    overdueTasks: number;
  }[];
  recentLeads: { id: string; name: string; status: LeadStatus; source: LeadSource; createdAt: string }[];
  recentActivities: {
    id: string;
    type: ActivityType;
    body: string;
    createdAt: string;
    author: NamedRef;
    lead: NamedRef | null;
  }[];
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  leadId: string | null;
  taskId: string | null;
}
