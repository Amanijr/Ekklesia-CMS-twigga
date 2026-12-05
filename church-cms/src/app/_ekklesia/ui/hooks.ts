'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

const noopSubscribe = (): (() => void) => () => {};

/**
 * `false` during SSR and hydration, `true` once rendering on the client.
 *
 * Use for output that must differ between server and client (portals that
 * need `document`, time-of-day text) without a `setMounted(true)` effect,
 * which causes a cascading render.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * Object URL for a local `File` / `Blob` preview (e.g. an image picked in a
 * form). Returns `null` when `blob` is null or before the URL is ready.
 *
 * The URL is revoked when `blob` changes or the component unmounts, and the
 * create/revoke pair lives in one effect so React StrictMode's dev
 * mount → unmount → mount cycle never leaves a revoked URL on screen.
 */
export function useObjectUrl(blob: Blob | null): string | null {
  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(
    null,
  );

  useEffect(() => {
    if (!blob) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setEntry(null);
      });
      return () => {
        active = false;
      };
    }
    const url = URL.createObjectURL(blob);
    let active = true;
    // Publish asynchronously so the effect body does not setState directly.
    void Promise.resolve().then(() => {
      if (active) setEntry({ blob, url });
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [blob]);

  return blob && entry?.blob === blob ? entry.url : null;
}

/**
 * Object URLs for a list of local image files (e.g. multi-photo pickers).
 * Returns one URL per file in the same order; empty slots stay `null` until ready.
 * All URLs are revoked when `files` changes or the component unmounts.
 */
export function useObjectUrls(files: readonly Blob[]): (string | null)[] {
  const [urls, setUrls] = useState<(string | null)[]>([]);
  const identity = files
    .map((file) =>
      file instanceof File
        ? `${file.name}:${file.size}:${file.lastModified}`
        : `${file.size}:${file.type}`,
    )
    .join('|');

  useEffect(() => {
    const created = files.map((file) => URL.createObjectURL(file));
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setUrls(created);
    });
    return () => {
      active = false;
      for (const url of created) URL.revokeObjectURL(url);
    };
    // `identity` tracks file content; `files` supplies the Blob references.
  }, [files, identity]);

  return files.length === urls.length ? urls : files.map(() => null);
}
