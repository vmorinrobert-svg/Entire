import type { VideoAspectRatio } from './videoMakerEngine';

export const FB_ACCESS_TOKEN = '[TOMAR TOKEN]';

export interface ConnectedFacebookPage {
  pageId: string;
  pageName: string;
  pageAccessToken: string;
}

export interface FacebookPublishResult {
  ok: boolean;
  videoId?: string;
  postUrl?: string;
  message: string;
}

export function resolveAccessToken(customAccessToken: string): string {
  const cleanToken = customAccessToken.trim();
  if (cleanToken && cleanToken !== '[TOMAR TOKEN]') {
    return cleanToken;
  }
  if (FB_ACCESS_TOKEN !== '[TOMAR TOKEN]') {
    return FB_ACCESS_TOKEN;
  }
  return '';
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function safeReadJsonResponse<T>(
  response: Response,
  label: string
): Promise<T> {
  const rawText = await response.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error(`${label} থেকে খালি উত্তর এসেছে (HTTP ${response.status})।`);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (trimmed.startsWith('<')) {
      if (response.status === 413) {
        throw new Error(
          `${label}: ভিডিও ফাইল বেশি বড় হওয়ায় সার্ভার গ্রহণ করেনি (HTTP 413)। আবার চেষ্টা করুন।`
        );
      }
      throw new Error(
        `${label} থেকে HTML এরর পাওয়া গেছে (HTTP ${response.status})। সার্ভার বা Token যাচাই করুন।`
      );
    }
    throw new Error(`${label} উত্তর পড়া যায়নি (HTTP ${response.status}): ${trimmed.slice(0, 100)}`);
  }
}

export async function uploadVideoInChunksIfLarge(videoBlob: Blob): Promise<string | null> {
  const DIRECT_LIMIT = 6 * 1024 * 1024;
  if (videoBlob.size <= DIRECT_LIMIT) return null;

  const CHUNK_SIZE = 4 * 1024 * 1024;
  const uploadId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const totalChunks = Math.ceil(videoBlob.size / CHUNK_SIZE);

  for (let i = 0; i < totalChunks; i++) {
    const slice = videoBlob.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch('/api/upload-chunk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-upload-id': uploadId,
            'x-chunk-index': String(i),
          },
          body: slice,
        });
        const parsed = await safeReadJsonResponse<{ ok?: boolean; error?: string }>(
          res,
          'ভিডিও আপলোড'
        );
        if (!res.ok || !parsed.ok) {
          throw new Error(parsed.error || `ভিডিও অংশ আপলোড ব্যর্থ (HTTP ${res.status})`);
        }
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        }
      }
    }
    if (lastErr) {
      throw lastErr;
    }
  }

  return uploadId;
}

/**
 * Fetches Page ID & Page Name automatically from Facebook Graph API v19.0 /me/accounts
 * using only the user's Access Token via server-side proxy (zero browser CORS issues).
 */
export async function connectFacebookPageByToken(
  tokenInput: string
): Promise<ConnectedFacebookPage> {
  const token = resolveAccessToken(tokenInput);
  if (!token) {
    throw new Error('আগে [ Page Access Token ] বক্সে আপনার Token বসান।');
  }

  const response = await fetch('/api/facebook/connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken: token }),
  });

  const data = await safeReadJsonResponse<{
    pageId?: string;
    pageName?: string;
    pageAccessToken?: string;
    error?: string;
  }>(response, 'Facebook Page Connect');

  if (!response.ok || !data.pageId || !data.pageName) {
    throw new Error(
      data.error ||
        'এই Token দিয়ে কোনো Facebook Page পাওয়া যায়নি। Token এবং permission যাচাই করুন।'
    );
  }

  return {
    pageId: data.pageId,
    pageName: data.pageName,
    pageAccessToken: data.pageAccessToken || token,
  };
}

/**
 * Publishes the generated video to the auto-discovered Facebook Page
 * via server-side Meta Graph API proxy (supports Reels 9:16 + Page Video 16:9).
 */
export async function publishVideoToFacebookPage(params: {
  videoBlob: Blob;
  extension: string;
  aspectRatio: VideoAspectRatio;
  durationSec?: number;
  title: string;
  description: string;
  hashtags: string;
  pageId: string;
  accessToken: string;
}): Promise<FacebookPublishResult> {
  const { pageId, accessToken } = params;

  if (!pageId || !accessToken) {
    return {
      ok: false,
      message:
        'Facebook এ পোস্ট করতে নিচে [ Page Access Token ] বসিয়ে [ CONNECT PAGE ] বাটনে চাপ দিন।',
    };
  }

  const uploadId = await uploadVideoInChunksIfLarge(params.videoBlob);

  const response = uploadId
    ? await fetch('/api/facebook/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadId,
          expectedSize: params.videoBlob.size,
          durationSec: params.durationSec,
          accessToken,
          pageId,
          aspectRatio: params.aspectRatio,
          extension: params.extension,
          title: params.title,
          description: params.description,
          hashtags: params.hashtags,
        }),
      })
    : await fetch('/api/facebook/publish', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'x-fb-token': accessToken,
          'x-fb-meta': utf8ToBase64(
            JSON.stringify({
              expectedSize: params.videoBlob.size,
              durationSec: params.durationSec,
              pageId,
              aspectRatio: params.aspectRatio,
              extension: params.extension,
              title: params.title,
              description: params.description,
              hashtags: params.hashtags,
            })
          ),
        },
        body: params.videoBlob,
      });

  const data = await safeReadJsonResponse<{
    ok?: boolean;
    videoId?: string;
    postUrl?: string;
    message?: string;
    error?: string;
  }>(response, 'Facebook Page আপলোড');

  if (!response.ok || !data.ok) {
    throw new Error(
      data.error || `Facebook আপলোড ব্যর্থ হয়েছে (HTTP ${response.status})`
    );
  }

  return {
    ok: true,
    videoId: data.videoId,
    postUrl: data.postUrl,
    message: data.message || 'Posted Successfully ✅',
  };
}
