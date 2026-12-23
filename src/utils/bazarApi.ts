import type {
  BazarVideoItem,
  CompetitionEntryItem,
  CreatorProfileState,
  UnifiedAppState,
} from '../types/bazar';

export async function fetchUnifiedAppState(): Promise<UnifiedAppState> {
  const res = await fetch('/api/app-state');
  if (!res.ok) {
    throw new Error('অ্যাপ ডেটা লোড করা যায়নি।');
  }
  return (await res.json()) as UnifiedAppState;
}

export function uploadMediaFile(
  file: Blob,
  filename: string,
  onProgress?: (percent: number) => void
): Promise<{ url: string; filename: string; bytes: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('x-filename', filename || 'upload.mp4');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error('আপলোড রেসপন্স পার্স করা যায়নি।'));
        }
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(parsed.error || `আপলোড ব্যর্থ (${xhr.status})`));
        } catch {
          reject(new Error(`আপলোড ব্যর্থ (${xhr.status})`));
        }
      }
    };
    xhr.onerror = () => reject(new Error('নেটওয়ার্ক সমস্যার কারণে আপলোড ব্যর্থ হয়েছে।'));
    xhr.send(file);
  });
}

export async function publishBazarVideo(payload: {
  title: string;
  category: string;
  description: string;
  accessType: 'free' | 'paid';
  priceBdt: number;
  videoUrl: string;
  thumbnailUrl?: string;
  durationLabel?: string;
  publicListing: boolean;
  allowComments: boolean;
  publishTrxId?: string;
}): Promise<{ item: BazarVideoItem; profile: CreatorProfileState }> {
  const res = await fetch('/api/bazar/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'পাবলিশ করা যায়নি।');
  return json;
}

export async function interactBazarVideo(payload: {
  id: string;
  action: 'like' | 'save' | 'share' | 'view' | 'comment';
  delta?: 1 | -1;
  author?: string;
  text?: string;
}): Promise<BazarVideoItem> {
  const res = await fetch('/api/bazar/interact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'অ্যাকশন সম্পন্ন হয়নি।');
  return json.item as BazarVideoItem;
}

export async function buyBazarTemplate(payload: {
  id: string;
  buyerName: string;
  buyerPhone: string;
  trxId: string;
}): Promise<{ item: BazarVideoItem; profile: CreatorProfileState }> {
  const res = await fetch('/api/bazar/buy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'পেমেন্ট সম্পন্ন হয়নি।');
  return json;
}

export async function submitCompetitionEntry(payload: {
  title: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationLabel?: string;
}): Promise<CompetitionEntryItem[]> {
  const res = await fetch('/api/competition/enter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'প্রতিযোগিতায় জমা দেওয়া যায়নি।');
  return json.competitionEntries as CompetitionEntryItem[];
}

export async function voteCompetitionEntry(id: string): Promise<CompetitionEntryItem[]> {
  const res = await fetch('/api/competition/vote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'ভোট দেওয়া যায়নি।');
  return json.competitionEntries as CompetitionEntryItem[];
}

export async function updateCreatorProfile(
  patch: Partial<Pick<CreatorProfileState, 'name' | 'phone' | 'handle' | 'avatarUrl' | 'bkashNumber' | 'isPro'>>
): Promise<CreatorProfileState> {
  const res = await fetch('/api/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'প্রোফাইল আপডেট করা যায়নি।');
  return json.profile as CreatorProfileState;
}

export async function submitWithdrawal(payload: {
  method: 'bKash' | 'নগদ' | 'ব্যাংক';
  accountNumber: string;
  amountBdt: number;
}): Promise<CreatorProfileState> {
  const res = await fetch('/api/profile/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'উইথড্র অনুরোধ ব্যর্থ হয়েছে।');
  return json.profile as CreatorProfileState;
}

export async function claimReferralBonus(): Promise<CreatorProfileState> {
  const res = await fetch('/api/profile/referral', { method: 'POST' });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'রেফারেল বোনাস যুক্ত করা যায়নি।');
  return json.profile as CreatorProfileState;
}

export async function markAllNotificationsRead(): Promise<CreatorProfileState> {
  const res = await fetch('/api/notifications/read', { method: 'POST' });
  const json = await res.json();
  if (!res.ok) throw new Error('নোটিফিকেশন আপডেট হয়নি।');
  return json.profile as CreatorProfileState;
}
