/** `GET /api/v1/expenses` row. */
export interface Expense {
  id: string;
  amountMinor: number;
  currency: string;
  expenseDate: string;
  purpose: string;
  organisationalUnitId: string | null;
  accountId: string | null;
  paymentAccountId: string | null;
  categoryId: string | null;
  financialAccountId: string | null;
  fundId: string | null;
  supplierId: string | null;
  reimbursementPersonId: string | null;
  attachmentMediaId: string | null;
  isRecurring: boolean;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'posted';
  journalId: string | null;
  paymentMethod: string | null;
  paymentReference: string | null;
  paidAt: string | null;
}
