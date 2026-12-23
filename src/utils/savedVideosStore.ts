import type {
  CharacterAppearance,
  VideoRenderStyle,
} from '../types/voice';
import type { SpecialVideoPackage } from './specialVideoEngine';
import type { StorySegment, VideoAspectRatio } from './videoMakerEngine';

export interface SavedStudioVideoItem {
  id: string;
  source: 'story' | 'special' | 'extra';
  title: string;
  description: string;
  hashtags: string;
  category: string;
  aspectRatio: VideoAspectRatio;
  styleMode?: VideoRenderStyle;
  durationSec: number;
  thumbnailDataUrl?: string;
  visualSeed?: number;
  castRoster?: CharacterAppearance[];
  storySegments?: StorySegment[];
  specialPackage?: SpecialVideoPackage;
  hasVideoBlob: boolean;
  fileExtension?: string;
  savedAt: string;
}

export const ENTIRE_SAVED_VIDEOS_UPDATED_EVENT = 'entire-creator-saved-videos-updated';

const META_STORAGE_KEY = 'entire_creator_saved_videos_meta_v1';
const IDB_NAME = 'entire_creator_saved_db_v1';
const IDB_STORE_BLOBS = 'video_blobs';

function openSavedDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_BLOBS)) {
          db.createObjectStore(IDB_STORE_BLOBS);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putVideoBlobInDb(id: string, blob: Blob): Promise<boolean> {
  const db = await openSavedDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_BLOBS, 'readwrite');
      tx.objectStore(IDB_STORE_BLOBS).put(blob, id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getSavedVideoBlob(id: string): Promise<Blob | null> {
  const db = await openSavedDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_BLOBS, 'readonly');
      const req = tx.objectStore(IDB_STORE_BLOBS).get(id);
      req.onsuccess = () => {
        db.close();
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function deleteVideoBlobFromDb(id: string): Promise<void> {
  const db = await openSavedDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_BLOBS, 'readwrite');
      tx.objectStore(IDB_STORE_BLOBS).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function loadSavedStudioVideos(): SavedStudioVideoItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedStudioVideoItem[]) : [];
  } catch {
    return [];
  }
}

function writeSavedMeta(list: SavedStudioVideoItem[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // If quota is tight due to dataURL thumbnails, strip thumbnails on older entries
    try {
      const trimmed = list.slice(0, 20).map((item, idx) =>
        idx >= 5 ? { ...item, thumbnailDataUrl: undefined } : item
      );
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage failure
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ENTIRE_SAVED_VIDEOS_UPDATED_EVENT));
  }
}

export async function saveStudioVideoItem(
  payload: Omit<SavedStudioVideoItem, 'id' | 'savedAt' | 'hasVideoBlob'> & { id?: string },
  videoBlob?: Blob | null
): Promise<SavedStudioVideoItem> {
  const id =
    payload.id ||
    `saved-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  let storedBlob = false;
  if (videoBlob && videoBlob.size > 0) {
    storedBlob = await putVideoBlobInDb(id, videoBlob);
  }

  const entry: SavedStudioVideoItem = {
    ...payload,
    id,
    hasVideoBlob: storedBlob,
    savedAt: new Date().toISOString(),
  };

  const existing = loadSavedStudioVideos().filter((x) => x.id !== id);
  writeSavedMeta([entry, ...existing]);
  return entry;
}

export async function attachBlobToSavedVideo(
  id: string,
  videoBlob: Blob,
  fileExtension = 'mp4'
): Promise<void> {
  const ok = await putVideoBlobInDb(id, videoBlob);
  if (!ok) return;
  const list = loadSavedStudioVideos().map((item) =>
    item.id === id ? { ...item, hasVideoBlob: true, fileExtension } : item
  );
  writeSavedMeta(list);
}

export async function deleteSavedStudioVideo(id: string): Promise<void> {
  await deleteVideoBlobFromDb(id);
  const next = loadSavedStudioVideos().filter((item) => item.id !== id);
  writeSavedMeta(next);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
