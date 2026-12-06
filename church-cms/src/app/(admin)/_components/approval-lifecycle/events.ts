'use client';

import { useEffect } from 'react';

const WORKFLOW_REFRESH_EVENT = 'ek-workflow-refresh';

/** Broadcasts that a workflow submission, verification, or approval changed so the inbox badge updates immediately. */
export function notifyWorkflowChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(WORKFLOW_REFRESH_EVENT));
}

/** Subscribes to client-side workflow state transitions. */
export function useOnWorkflowChanged(callback: () => void): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (): void => {
      callback();
    };
    window.addEventListener(WORKFLOW_REFRESH_EVENT, handler);
    return () => {
      window.removeEventListener(WORKFLOW_REFRESH_EVENT, handler);
    };
  }, [callback]);
}
