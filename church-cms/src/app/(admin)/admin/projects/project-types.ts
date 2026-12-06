/** `GET /api/v1/projects[/:id]` shapes. Detail adds the optional arrays. */
export interface ProjectMediaItem {
  id: string;
  mediaAssetId: string;
  sortOrder: number;
  caption: string | null;
  url: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string | null;
  purpose: string | null;
  contributionPolicy: 'voluntary' | 'voluntary_commitment' | 'required';
  organisationalUnitId: string | null;
  fundId: string | null;
  budgetId: string | null;
  ownerPersonId: string | null;
  targetAmountMinor: number | null;
  currency: string;
  status: 'draft' | 'pending_approval' | 'active' | 'closed';
  startsOn: string | null;
  endsOn: string | null;
  publishedAt?: string | null;
  closedAt?: string | null;
  dispositionToFundId?: string | null;
  dispositionNote?: string | null;
  accountabilityReport?: string | null;
  /** Posted income only. */
  raisedMinor?: number;
  committedMinor?: number;
  pendingMinor?: number;
  postedMinor?: number;
  media?: ProjectMediaItem[];
  coverUrl?: string | null;
  assignments?: Array<{ id: string; personId: string; role: string | null; status: string }>;
  commitments?: Array<{
    id: string;
    projectId: string;
    personId: string;
    amountMinor: number;
    currency: string;
    status: string;
    dueOn: string | null;
  }>;
  contributions?: Array<{
    id: string;
    personId: string | null;
    commitmentId: string | null;
    amountMinor: number;
    currency: string;
    contributedOn: string;
    status: string;
    paymentReference: string | null;
    paymentMethod: string | null;
    journalId: string | null;
  }>;
  interestRequests?: Array<{
    id: string;
    projectId: string;
    personId: string;
    note: string | null;
    status: string;
    createdAt: string;
  }>;
}
