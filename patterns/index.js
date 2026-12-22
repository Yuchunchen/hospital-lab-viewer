'use strict';

/**
 * index.js — Entry point for the pattern library (Node side: validate / build).
 *
 * Architecture (v0.2):
 *   - catalog.js      — master list of every test (universal fields only)
 *   - viewer.js       — viewer manifest (ids + page/col/section overrides)
 *   - normalizers.js  — named value-transform functions referenced by id
 *   - computed.js     — derived-value formulas
 */

let catalog, viewerManifest, viewerA5Manifest, normalizers, computed;

if (typeof require === 'function') {
  catalog          = require('./catalog');
  viewerManifest   = require('./viewer');
  viewerA5Manifest = viewerManifest.VIEWER_A5_MANIFEST || [];
  normalizers      = require('./normalizers');
  computed         = require('./computed');
} else if (typeof window !== 'undefined') {
  catalog          = window.HOSPITAL_LAB_PATTERNS_CATALOG          || [];
  viewerManifest   = window.HOSPITAL_LAB_PATTERNS_VIEWER_MANIFEST  || [];
  viewerA5Manifest = window.HOSPITAL_LAB_PATTERNS_VIEWER_A5_MANIFEST || [];
  normalizers      = window.HOSPITAL_LAB_PATTERNS_NORMALIZERS      || {};
  computed         = window.HOSPITAL_LAB_PATTERNS_COMPUTED         ||
                     { COMPUTATIONS:[], HELPERS:{} };
}

// If `normalize` is a string name, replace it with the actual function.
function rehydrateNormalize(entry) {
  if (typeof entry.normalize === 'string') {
    var fn = normalizers[entry.normalize];
    if (typeof fn === 'function') {
      entry.normalize = fn;
    } else {
      if (typeof console !== 'undefined') {
        console.warn('[hospital-lab-patterns] unknown normalizer "' + entry.normalize + '" referenced by ' + entry.id);
      }
      delete entry.normalize;
    }
  }
  return entry;
}

// Resolve a manifest entry against the catalog by id; manifest fields
// override catalog fields. Returns merged entries with rehydrated normalizers.
function resolveManifest(manifest, cat) {
  var byId = new Map(cat.map(function (e) { return [e.id, e]; }));
  var out = [];
  manifest.forEach(function (m) {
    var id = typeof m === 'string' ? m : m.id;
    var base = byId.get(id);
    if (!base) {
      if (typeof console !== 'undefined') {
        console.warn('[hospital-lab-patterns] manifest references unknown id: "' + id + '"');
      }
      return;
    }
    var merged = typeof m === 'string'
      ? Object.assign({}, base)
      : Object.assign({}, base, m);
    rehydrateNormalize(merged);
    out.push(merged);
  });
  return out;
}

var viewer   = resolveManifest(viewerManifest, catalog);
var viewerA5 = resolveManifest(viewerA5Manifest, catalog);

function byId(id, scope) {
  if (scope === 'catalog')  return catalog.find(function (t) { return t.id === id; }) || null;
  return viewer.find(function (t) { return t.id === id; }) || null;
}

function filterByHospital(cat, hospital) {
  return cat.filter(function (t) { return !t.hospitalScope || t.hospitalScope === hospital; });
}

function trackOnlyIds() {
  var inUse = new Set();
  viewerManifest.forEach(function (m) { inUse.add(typeof m === 'string' ? m : m.id); });
  return catalog.filter(function (e) { return !inUse.has(e.id); }).map(function (e) { return e.id; });
}

var exported = {
  catalog: catalog,
  viewer: viewer,
  viewerA5: viewerA5,
  viewerA5Manifest: viewerA5Manifest,
  normalizers:        normalizers,
  computed:           computed.COMPUTATIONS,
  computedHelpers:    computed.HELPERS,
  byId: byId,
  filterByHospital: filterByHospital,
  resolveManifest: resolveManifest,
  rehydrateNormalize: rehydrateNormalize,
  trackOnlyIds: trackOnlyIds,
  version: '0.4.0',
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = exported;
}
if (typeof window !== 'undefined') {
  window.HospitalLabPatterns = exported;
}
