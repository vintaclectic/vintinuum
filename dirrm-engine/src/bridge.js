// What DirHavenBridge does inside DirHaven, for a page outside it: turn an item into something
// the DirHaven player can load. Files go through the brain's lanes (vintinuum-api/dirrm-lanes.js).
import { VIDEO_CONVERT, extOf, nameCandidates } from '@dh/player/core/mediaKind.js';
import { fetchJsonQuick } from '@dh/player/DirHavenBridge.js';
import { API } from './net.js';

const KINDS = { audio: 'audio', image: 'image', pdf: 'pdf', ebook: 'ebook', comic: 'comic', text: 'text', archive: 'archive', file: 'file' };
const PRIVATE = /^(localhost|.*\.local|\[?::1\]?|0\.|10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i;

/** The viewer's browser can reach it and the brain cannot: this page's own files, local files, their LAN. */
function isLocal(url) {
  if (/^(blob|data):/i.test(url)) return true;
  try { const u = new URL(url, location.href); return u.origin === location.origin || u.origin === window.__DIRRM_API_ORIGIN || PRIVATE.test(u.hostname); } catch { return true; }
}
export const lane = (url, extra) => `${API}/api/proxy-media?` + new URLSearchParams({ url, ...extra });

const convertible = (item) => nameCandidates(item, location.origin).some((n) => VIDEO_CONVERT.has(extOf(n)));
const isPlaylist = (item) => nameCandidates(item, location.origin).some((n) => extOf(n) === 'm3u8');

export const StandaloneBridge = {
  async resolveMediaSource(item, { quality, startTimeSec, durationSec, signal } = {}) {
    const kind = KINDS[item.type] || (isPlaylist(item) ? 'hls' : 'direct');
    const poster = item.thumbUrl ? { poster: item.thumbUrl } : {};
    if (isLocal(item.url)) return { url: item.url, kind, ...poster };
    if (item.type !== 'video') {
      const out = { url: lane(item.url), kind, originalUrl: item.url, ...poster };
      if (kind === 'image') out.fallbackUrl = item.url;
      return out;
    }
    if (kind === 'hls') return { url: lane(item.url), kind, ...poster };
    const pinned = quality && quality !== 'auto' && quality !== 'source';
    if (!pinned && !convertible(item)) return { url: lane(item.url), kind, ...poster };
    // A converted stream has no byte ranges and no length of its own: it starts where it is told
    // to, and the file's real duration has to be asked for.
    let duration = durationSec;
    if (!duration) {
      try { duration = (await fetchJsonQuick('/api/dirrm/probe?' + new URLSearchParams({ url: item.url }), 15000, signal)).duration; }
      catch (e) { if (signal?.aborted) throw e; }
    }
    const start = Math.max(0, Math.min(86400, startTimeSec || 0));
    const extra = { fixed: '1', quality: pinned ? quality : 'auto' };
    if (start) extra.start = String(start);
    return { url: lane(item.url, extra), kind, ...(pinned ? { quality } : {}), transcodeStartSec: start, sourceDurationSec: duration || undefined, ...poster };
  },
  async getDirectoryContext(item) { return { directoryUrl: item.directoryUrl || '', position: undefined, lineage: [] }; },
};
