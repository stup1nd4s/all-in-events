const assert = require('node:assert/strict');
const test = require('node:test');
const { geocodeAddress } = require('../src/utils/geocode');

test('geocodes and caches a public event address', async () => {
  const originalFetch = global.fetch;
  const originalEndpoint = process.env.NOMINATIM_URL;
  const originalUserAgent = process.env.GEOCODER_USER_AGENT;
  const requests = [];
  process.env.NOMINATIM_URL = 'https://geocoder.example.test/search';
  process.env.GEOCODER_USER_AGENT = 'All-In-Events test';
  global.fetch = async (url, options) => {
    requests.push({ url: new URL(url), options });
    return {
      ok: true,
      status: 200,
      json: async () => [{ lat: '7.0731', lon: '125.6128' }]
    };
  };

  try {
    const first = await geocodeAddress('Unique test venue 418', 'Davao City');
    const cached = await geocodeAddress('Unique test venue 418', 'Davao City');

    assert.deepEqual(first, { lat: 7.0731, lng: 125.6128 });
    assert.deepEqual(cached, first);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url.searchParams.get('format'), 'jsonv2');
    assert.equal(requests[0].url.searchParams.get('q'), 'Unique test venue 418, Davao City');
    assert.equal(requests[0].options.headers['User-Agent'], 'All-In-Events test');
  } finally {
    global.fetch = originalFetch;
    if (originalEndpoint === undefined) delete process.env.NOMINATIM_URL;
    else process.env.NOMINATIM_URL = originalEndpoint;
    if (originalUserAgent === undefined) delete process.env.GEOCODER_USER_AGENT;
    else process.env.GEOCODER_USER_AGENT = originalUserAgent;
  }
});

test('unmatched addresses return no pin and cache the miss', async () => {
  const originalFetch = global.fetch;
  let requests = 0;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => {
      requests += 1;
      return [];
    }
  });

  try {
    const first = await geocodeAddress('Unique nonexistent venue 732', 'Nowhere City');
    const cached = await geocodeAddress('Unique nonexistent venue 732', 'Nowhere City');
    assert.equal(first, null);
    assert.equal(cached, null);
    assert.equal(requests, 1);
  } finally {
    global.fetch = originalFetch;
  }
});
