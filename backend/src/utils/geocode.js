const CACHE = new Map();
const NEGATIVE_CACHE = new Map();
const CACHE_LIMIT = 1000;
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_INTERVAL_MS = 1100;

let lastRequestAt = 0;
let requestQueue = Promise.resolve();

function normalizeQuery(address, city) {
  const parts = [address, city]
    .map(part => (part || '').trim().replace(/\s+/g, ' '))
    .filter(Boolean);
  if (!parts.length) throw new Error('An event address is required to locate the map pin');
  return parts.join(', ');
}

async function requestNominatim(url) {
  const previousRequest = requestQueue;
  let releaseRequest;
  requestQueue = new Promise(resolve => {
    releaseRequest = resolve;
  });
  await previousRequest;

  try {
    const wait = REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt);
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    lastRequestAt = Date.now();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      return await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': process.env.GEOCODER_USER_AGENT
            || 'All-In-Events/1.0 (https://all-in-events.kquiza-220000000967.workers.dev)'
        },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
  } finally {
    releaseRequest();
  }
}

async function geocodeAddress(address, city) {
  const query = normalizeQuery(address, city);
  const cacheKey = query.toLowerCase();
  if (CACHE.has(cacheKey)) {
    return { ...CACHE.get(cacheKey) };
  }
  const negativeCacheTime = NEGATIVE_CACHE.get(cacheKey);
  if (negativeCacheTime && Date.now() - negativeCacheTime < NEGATIVE_CACHE_TTL_MS) {
    return null;
  }
  NEGATIVE_CACHE.delete(cacheKey);

  const endpoint = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search';
  const url = new URL(endpoint);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '1');
  url.searchParams.set('q', query);

  let response;
  try {
    response = await requestNominatim(url);
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('Address lookup timed out. Please try again.');
    }
    throw new Error(`Could not reach the address lookup service: ${error.message}`);
  }

  if (response.status === 429) {
    throw new Error('Address lookup is temporarily rate-limited. Please try again shortly.');
  }
  if (!response.ok) {
    throw new Error(`Address lookup failed with HTTP ${response.status}. Please try again later.`);
  }

  const results = await response.json();
  if (!results.length) {
    if (NEGATIVE_CACHE.size >= CACHE_LIMIT) {
      NEGATIVE_CACHE.delete(NEGATIVE_CACHE.keys().next().value);
    }
    NEGATIVE_CACHE.set(cacheKey, Date.now());
    return null;
  }

  const coordinates = {
    lat: Number(results[0].lat),
    lng: Number(results[0].lon)
  };
  if (!Number.isFinite(coordinates.lat) || !Number.isFinite(coordinates.lng)
    || Math.abs(coordinates.lat) > 90 || Math.abs(coordinates.lng) > 180) {
    throw new Error('Address lookup returned invalid map coordinates.');
  }

  if (CACHE.size >= CACHE_LIMIT) CACHE.delete(CACHE.keys().next().value);
  NEGATIVE_CACHE.delete(cacheKey);
  CACHE.set(cacheKey, coordinates);
  return { ...coordinates };
}

module.exports = { geocodeAddress };
