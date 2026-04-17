/**
 * Subset of GHL v2 response shapes that we rely on. These aren't exhaustive —
 * only the fields we actually read or write are typed. Everything else stays
 * on the wire and is ignored.
 */

export interface GhlContact {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  companyName?: string;
  tags?: string[];
  assignedTo?: string; // owner
  source?: string;
  lastActivityDate?: string;
  dateAdded?: string;
  dateUpdated?: string;
}

export interface GhlOpportunity {
  id: string;
  name?: string;
  contactId?: string;
  pipelineId: string;
  pipelineStageId: string;
  status: "open" | "won" | "lost" | "abandoned";
  monetaryValue?: number;
  assignedTo?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GhlPipeline {
  id: string;
  name: string;
  stages: Array<{ id: string; name: string; position: number }>;
}

export interface GhlTask {
  id: string;
  title: string;
  body?: string;
  assignedTo?: string;
  contactId?: string;
  dueDate?: string;
  completed?: boolean;
  dateAdded?: string;
  dateUpdated?: string;
}

export interface GhlUser {
  id: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  roles?: { type?: string; role?: string };
  deleted?: boolean;
}

export interface Paginated<T> {
  items?: T[];
  // GHL is inconsistent: different endpoints use different keys
  contacts?: T[];
  opportunities?: T[];
  tasks?: T[];
  users?: T[];
  meta?: {
    total?: number;
    nextPageUrl?: string;
    startAfter?: string;
    startAfterId?: string;
  };
}
