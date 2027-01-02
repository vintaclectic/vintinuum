// The player's source asks its own origin for "/api/…". Outside DirHaven those lanes live on
// the Vintinuum brain, so a "/api/…" address leaving this page is pointed there. The build
// replaces window.location.origin in the player's source with window.__DIRRM_API_ORIGIN, so its
// own same-origin checks agree with what the element ends up loading.
export const API = String(window.__VINTINUUM_API_BASE || 'https://api.vintaclectic.com').replace(/\/$/, '');
window.__DIRRM_API_ORIGIN = new URL(API, location.href).origin;

export const abs = (u) => (typeof u === 'string' && u.startsWith('/api/') ? API + u : u);
const onApi = (u) => typeof u === 'string' && u.startsWith(API + '/');

const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? abs(input) : input;
  const res = await nativeFetch(url, init);
  // "The last 64 KB" of a file smaller than that: many servers refuse instead of sending it whole.
  if (res.status === 416 && /^bytes=-\d+$/.test(init?.headers?.Range || '')) return nativeFetch(url, { ...init, headers: { ...init.headers, Range: 'bytes=0-' } });
  return res;
};
if (window.__DIRRM_API_ORIGIN !== location.origin) {
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...rest) { return open.call(this, m, abs(u), ...rest); };
}

// Web Audio hears silence from a cross-origin file unless it was requested with CORS. The brain's
// lanes allow it; a stranger's server usually does not, so only the lanes are asked that way.
function prepare(el, url) {
  const u = abs(url);
  if (el instanceof HTMLMediaElement && !el.dataset.dirrmKeep) {
    if (onApi(u)) el.crossOrigin = 'anonymous'; else el.removeAttribute('crossorigin');
  }
  return u;
}
for (const C of [HTMLMediaElement, HTMLImageElement]) {
  const d = Object.getOwnPropertyDescriptor(C.prototype, 'src');
  Object.defineProperty(C.prototype, 'src', { ...d, set(v) { d.set.call(this, prepare(this, String(v))); } });
}
const setAttribute = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (name, value) {
  if (typeof value === 'string' && value.startsWith('/api/') && (name === 'src' || name === 'href' || name === 'poster')) {
    value = prepare(this, value);
  }
  return setAttribute.call(this, name, value);
};
