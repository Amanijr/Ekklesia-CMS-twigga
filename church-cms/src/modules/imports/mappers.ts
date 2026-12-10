type Job = {
  id: string;
  jobType: string;
  status: string;
  mediaAssetId: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  sourceSnapshot: unknown;
};

type Row = {
  id: string;
  rowNumber: number;
  status: string;
  payload: unknown;
  errorCode: string | null;
};

export function toImportJobResponse(row: Job, extras?: { summary?: Record<string, number> }) {
  return {
    id: row.id,
    jobType: row.jobType,
    status: row.status,
    mediaAssetId: row.mediaAssetId,
    startedAt: row.startedAt ? row.startedAt.toISOString() : null,
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    rowCount: Array.isArray(row.sourceSnapshot) ? row.sourceSnapshot.length : 0,
    summary: extras?.summary,
  };
}

export function toImportRowResponse(row: Row) {
  return {
    id: row.id,
    rowNumber: row.rowNumber,
    status: row.status,
    payload: row.payload,
    errorCode: row.errorCode,
  };
}
