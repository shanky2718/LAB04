/**
 * ASTRARESQ – MASTER APPLICATION CONTROLLER (app.js)
 * Implements Complete HTML5 APIs Integrated System:
 * - Service Worker (Task 1 & P5)
 * - Local Storage Preferences (Task 2)
 * - Session Storage Draft Autosave (Task 3 & P6)
 * - Native Geolocation with Fallbacks (Task 4)
 * - Native IndexedDB with Promise Wrappers & Migration (Task 5, P3 & P4)
 * - Web Worker Multithreading & Benchmark (Task 6 & P1)
 * - Native Canvas 2D Visual Analytics with Hit-Testing (Task 7 & P2)
 * - Simulated Ambulance Fleet & Smart Response Insight Engine (Tasks 13 & 14)
 */

'use strict';

// =============================================================================
// GLOBAL STATE & PARAMETER REGISTRY
// =============================================================================
const AppState = {
  // Register Number Parameters (Dynamically recomputed from R)
  R: 247,
  P1: 1, // R % 3: 0=Clustering, 1=Rolling Stats, 2=Z-Score Anomaly
  P2: 3, // R % 4: 0=Bar, 1=Line, 2=Geo Scatter, 3=Donut
  P3: 9700, // 5000 + 100 * (R % 50)
  P4: 'astraresq_247', // DB Name
  P5_v1: 'astraresq-247-v1',
  P5_v2: 'astraresq-247-v2',
  P6_seconds: 5, // 2 + (R % 4) seconds

  // Local Storage Settings
  settings: {
    dispatcherName: 'Officer V. Ramanathan',
    defaultCategory: 'Cardiac emergency',
    priorityThreshold: 'P1 - Critical',
    canvasTheme: 'cyber-navy',
    warningThreshold: 12.0
  },

  // Geolocation State
  currentLocation: {
    latitude: null,
    longitude: null,
    accuracy: null,
    status: 'pending' // 'captured', 'manual', 'pending', 'error'
  },

  // Active Incidents & Database
  db: null,
  dbVersion: 1,
  incidents: [],
  filteredIncidents: [],
  currentPage: 1,
  pageSize: 8,

  // Worker & Analysis State
  worker: null,
  isWorkerRunning: false,
  lastAnalysisResults: null,
  benchmarkWorkerTime: 0,
  benchmarkMainThreadTime: 0,

  // Ambulance Fleet Simulation State
  ambulances: [
    { id: 'AMB-101', name: 'Alpha-1 (ALS)', status: 'Available', location: 'Indiranagar (12.9784, 77.6408)', assignedIncidentId: null, completedTrips: 14 },
    { id: 'AMB-102', name: 'Bravo-2 (ALS)', status: 'Available', location: 'Koramangala (12.9352, 77.6245)', assignedIncidentId: null, completedTrips: 19 },
    { id: 'AMB-103', name: 'Charlie-3 (BLS)', status: 'Available', location: 'Jayanagar (12.9308, 77.5838)', assignedIncidentId: null, completedTrips: 9 },
    { id: 'AMB-104', name: 'Delta-4 (BLS)', status: 'Available', location: 'Whitefield (12.9698, 77.7500)', assignedIncidentId: null, completedTrips: 22 },
    { id: 'AMB-105', name: 'Echo-5 (PTV)', status: 'Available', location: 'Malleshwaram (13.0031, 77.5643)', assignedIncidentId: null, completedTrips: 11 },
    { id: 'AMB-106', name: 'Foxtrot-6 (ALS)', status: 'Available', location: 'Hebbal (13.0358, 77.5970)', assignedIncidentId: null, completedTrips: 16 }
  ],

  // Session State
  sessionIncidentsAdded: 0,
  autosaveTimerId: null,
  activeFilter: {
    category: 'ALL',
    priority: 'ALL',
    search: '',
    startDate: '',
    endDate: ''
  },

  // Canvas Hit-Testing State
  canvasHitRegions: []
};

// =============================================================================
// 1. DYNAMIC PARAMETER RECALCULATOR (R -> P1..P6)
// =============================================================================
function recalculateParameters(rVal) {
  const R = parseInt(rVal, 10);
  if (isNaN(R) || R < 0) {
    showToast('Invalid register number. Enter a valid positive integer.', 'error');
    return;
  }

  AppState.R = R;
  AppState.P1 = R % 3;
  AppState.P2 = R % 4;
  AppState.P3 = 5000 + 100 * (R % 50);
  AppState.P4 = `astraresq_${R}`;
  AppState.P5_v1 = `astraresq-${R}-v1`;
  AppState.P5_v2 = `astraresq-${R}-v2`;
  AppState.P6_seconds = 2 + (R % 4);

  // Update UI Header Parameter Badges
  const p1Names = [
    `P1: 0 (Proximity D=${50 + R}m)`,
    `P1: 1 (Rolling W=${3 + (R % 5)})`,
    `P1: 2 (Z-Score T=${(1.5 + 0.25 * (R % 5)).toFixed(2)})`
  ];
  const p2Names = [
    'P2: 0 (Bar Chart)',
    'P2: 1 (Timeline Line)',
    'P2: 2 (Geo Scatter)',
    'P2: 3 (Category Donut)'
  ];

  document.getElementById('badgeP1').textContent = p1Names[AppState.P1];
  document.getElementById('badgeP2').textContent = p2Names[AppState.P2];
  document.getElementById('badgeP3').textContent = `P3: ${AppState.P3}`;
  document.getElementById('badgeP4').textContent = `P4: ${AppState.P4}`;
  document.getElementById('badgeP5P6').textContent = `P5: ${AppState.P5_v1} | P6: ${AppState.P6_seconds}s Autosave`;
  document.getElementById('activeP1AlgorithmBadge').textContent = `Active ${p1Names[AppState.P1]}`;
  document.getElementById('badgeDbTarget').textContent = `Target DB: ${AppState.P4}`;
  document.getElementById('synthVolumeInput').value = AppState.P3;

  // Sync Chart Select Dropdown with P2
  document.getElementById('chartTypeSelect').value = String(AppState.P2);

  // Restart Autosave interval with exact P6 interval
  restartSessionAutosaveInterval();

  // Notify Service Worker of new R & Cache name
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      action: 'SET_CONFIG',
      registerNumber: String(AppState.R),
      version: 'v1'
    });
  }

  showToast(`Parameters updated for R=${R}: DB=${AppState.P4}, P1=${AppState.P1}, P2=${AppState.P2}, P3=${AppState.P3}, P6=${AppState.P6_seconds}s`, 'success');

  // Re-open/Switch IndexedDB for this R
  initIndexedDB().then(() => {
    loadIncidentsFromDB();
  });
}

// =============================================================================
// 2. TASK 1: SERVICE WORKER & PWA MANAGEMENT
// =============================================================================
function initServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js')
        .then((reg) => {
          console.log('[PWA] Service Worker registered with scope:', reg.scope);
          
          // Initial configure message
          if (reg.active) {
            reg.active.postMessage({
              action: 'SET_CONFIG',
              registerNumber: String(AppState.R),
              version: 'v1'
            });
          }
        })
        .catch((err) => {
          console.warn('[PWA] Service Worker registration failed:', err);
        });
    });

    // Listen to Service Worker messages
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.action === 'CACHE_UPGRADED') {
        showToast(event.data.message || 'Cache upgraded to v2', 'success');
      }
    });
  }

  // Network Online / Offline Detection
  function updateNetworkStatus() {
    const pill = document.getElementById('networkStatusPill');
    const text = document.getElementById('networkStatusText');
    if (navigator.onLine) {
      pill.className = 'status-pill online';
      text.textContent = 'ONLINE';
      showToast('Network restored. System online.', 'success');
    } else {
      pill.className = 'status-pill offline';
      text.textContent = 'OFFLINE';
      showToast('Offline Mode engaged. Full local operation active.', 'error');
    }
  }

  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  updateNetworkStatus();

  // Button to trigger genuine SW cache v1 -> v2 upgrade
  document.getElementById('btnUpgradeSWCache').addEventListener('click', () => {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) {
      showToast('Service Worker controller not available yet. Refresh page.', 'error');
      return;
    }

    const messageChannel = new MessageChannel();
    messageChannel.port1.onmessage = (event) => {
      if (event.data && event.data.success) {
        document.getElementById('swUpgradeStatus').textContent = `✓ Migrated to ${event.data.newCache}`;
        showToast(`Service Worker Cache Upgraded: ${event.data.oldCache} → ${event.data.newCache}`, 'success');
      } else {
        showToast('Cache upgrade failed: ' + (event.data ? event.data.error : 'Unknown'), 'error');
      }
    };

    navigator.serviceWorker.controller.postMessage({
      action: 'UPGRADE_TO_V2'
    }, [messageChannel.port2]);
  });
}

// =============================================================================
// 3. TASK 2: LOCAL STORAGE PREFERENCES
// =============================================================================
const STORAGE_KEY_SETTINGS = 'astraresq_settings';

function loadLocalStorageSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      AppState.settings = { ...AppState.settings, ...parsed };
    }
  } catch (err) {
    console.error('[LocalStorage] Error parsing settings:', err);
  }

  // Apply loaded settings to DOM inputs & themes
  document.getElementById('settingDispatcherName').value = AppState.settings.dispatcherName;
  document.getElementById('settingDefaultCategory').value = AppState.settings.defaultCategory;
  document.getElementById('settingPriorityThreshold').value = AppState.settings.priorityThreshold;
  document.getElementById('settingCanvasTheme').value = AppState.settings.canvasTheme;
  document.getElementById('settingWarningThreshold').value = AppState.settings.warningThreshold;

  // Apply default category to registration form
  document.getElementById('incidentCategory').value = AppState.settings.defaultCategory;

  // Apply visual theme
  document.body.setAttribute('data-theme', AppState.settings.canvasTheme);
}

function saveLocalStorageSettings() {
  AppState.settings = {
    dispatcherName: document.getElementById('settingDispatcherName').value.trim() || 'Dispatcher',
    defaultCategory: document.getElementById('settingDefaultCategory').value,
    priorityThreshold: document.getElementById('settingPriorityThreshold').value,
    canvasTheme: document.getElementById('settingCanvasTheme').value,
    warningThreshold: parseFloat(document.getElementById('settingWarningThreshold').value) || 12.0
  };

  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(AppState.settings));

  // Update theme and UI
  document.body.setAttribute('data-theme', AppState.settings.canvasTheme);
  document.getElementById('incidentCategory').value = AppState.settings.defaultCategory;

  showToast('Settings saved to LocalStorage as single JSON object.', 'success');

  // Trigger Canvas Redraw & Reanalysis with new settings
  renderCanvasChart();
  if (AppState.incidents.length > 0) {
    updateSmartResponseEngine();
  }
}

function resetLocalStorageSettings() {
  AppState.settings = {
    dispatcherName: 'Officer V. Ramanathan',
    defaultCategory: 'Cardiac emergency',
    priorityThreshold: 'P1 - Critical',
    canvasTheme: 'cyber-navy',
    warningThreshold: 12.0
  };
  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(AppState.settings));
  loadLocalStorageSettings();
  showToast('Settings reset to system defaults.', 'success');
  renderCanvasChart();
}

// =============================================================================
// 4. TASK 3: SESSION STORAGE & DRAFT AUTOSAVE (P6)
// =============================================================================
const STORAGE_KEY_DRAFT = 'astraresq_form_draft';
const STORAGE_KEY_SESSION_STATS = 'astraresq_session_stats';

function saveIncidentDraft() {
  const draft = {
    category: document.getElementById('incidentCategory').value,
    severity: document.getElementById('incidentSeverity').value,
    priority: document.getElementById('incidentPriority').value,
    simulatedResponseTime: document.getElementById('simulatedResponseTime').value,
    description: document.getElementById('incidentDescription').value,
    manualLat: document.getElementById('manualLat').value,
    manualLon: document.getElementById('manualLon').value,
    locationStatus: AppState.currentLocation.status,
    timestamp: new Date().toISOString()
  };

  sessionStorage.setItem(STORAGE_KEY_DRAFT, JSON.stringify(draft));

  const now = new Date();
  const timeStr = now.toTimeString().split(' ')[0];
  document.getElementById('draftSaveTime').textContent = `Saved ${timeStr}`;
}

function restoreIncidentDraft() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_DRAFT);
    if (!raw) return;

    const draft = JSON.parse(raw);
    if (draft.category) document.getElementById('incidentCategory').value = draft.category;
    if (draft.severity) {
      document.getElementById('incidentSeverity').value = draft.severity;
      document.getElementById('severityDisplay').textContent = draft.severity;
    }
    if (draft.priority) document.getElementById('incidentPriority').value = draft.priority;
    if (draft.simulatedResponseTime) document.getElementById('simulatedResponseTime').value = draft.simulatedResponseTime;
    if (draft.description) document.getElementById('incidentDescription').value = draft.description;
    if (draft.manualLat) document.getElementById('manualLat').value = draft.manualLat;
    if (draft.manualLon) document.getElementById('manualLon').value = draft.manualLon;

    document.getElementById('draftSaveTime').textContent = 'Draft restored';
    showToast('Unsaved incident form draft restored from Session Storage.', 'success');
  } catch (err) {
    console.error('[SessionStorage] Error restoring draft:', err);
  }
}

function clearIncidentDraft() {
  sessionStorage.removeItem(STORAGE_KEY_DRAFT);
  document.getElementById('draftSaveTime').textContent = 'Draft cleared';
}

function restartSessionAutosaveInterval() {
  if (AppState.autosaveTimerId) {
    clearInterval(AppState.autosaveTimerId);
  }
  // Parameter P6 exact interval in milliseconds
  const intervalMs = AppState.P6_seconds * 1000;
  AppState.autosaveTimerId = setInterval(() => {
    saveIncidentDraft();
  }, intervalMs);
  console.log(`[SessionStorage] Periodic autosave scheduled every ${AppState.P6_seconds} seconds (P6).`);
}

function loadSessionStats() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_SESSION_STATS);
    if (raw) {
      const stats = JSON.parse(raw);
      AppState.sessionIncidentsAdded = stats.sessionIncidentsAdded || 0;
      document.getElementById('kpiSessionCount').textContent = `Session: +${AppState.sessionIncidentsAdded} added`;
    }
  } catch (e) {
    // Ignore
  }
}

function recordSessionIncidentAdded() {
  AppState.sessionIncidentsAdded++;
  document.getElementById('kpiSessionCount').textContent = `Session: +${AppState.sessionIncidentsAdded} added`;
  sessionStorage.setItem(STORAGE_KEY_SESSION_STATS, JSON.stringify({
    sessionIncidentsAdded: AppState.sessionIncidentsAdded
  }));
}

// =============================================================================
// 5. TASK 4: GEOLOCATION API (Promise-Wrapped with Error Handling)
// =============================================================================
function captureGeolocationPromise(options = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation API is not supported by your browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      (error) => reject(error),
      options
    );
  });
}

async function handleCaptureGPS() {
  const geoStatus = document.getElementById('geoStatus');
  const geoLat = document.getElementById('geoLat');
  const geoLon = document.getElementById('geoLon');
  const geoAcc = document.getElementById('geoAcc');

  geoStatus.className = 'geo-status-indicator pending';
  geoStatus.textContent = 'Acquiring high-accuracy GPS coordinates...';

  try {
    const position = await captureGeolocationPromise({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0
    });

    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    const acc = Math.round(position.coords.accuracy);

    AppState.currentLocation = {
      latitude: lat,
      longitude: lon,
      accuracy: acc,
      status: 'captured'
    };

    geoLat.textContent = lat.toFixed(5);
    geoLon.textContent = lon.toFixed(5);
    geoAcc.textContent = `${acc} m`;

    geoStatus.className = 'geo-status-indicator success';
    geoStatus.textContent = `✓ GPS Captured: (${lat.toFixed(4)}, ${lon.toFixed(4)}) with ±${acc}m accuracy.`;
    showToast(`GPS Position Captured (±${acc}m accuracy)`, 'success');
    saveIncidentDraft();

  } catch (error) {
    let errorMsg = 'GPS acquisition failed.';
    switch (error.code) {
      case 1: // PERMISSION_DENIED
        errorMsg = 'Permission Denied: User denied access to GPS Geolocation. Manual coordinates enabled.';
        break;
      case 2: // POSITION_UNAVAILABLE
        errorMsg = 'Position Unavailable: Network/GPS location could not be determined. Using manual fallback.';
        break;
      case 3: // TIMEOUT
        errorMsg = 'Timeout: Geolocation request timed out (10s limit exceeded).';
        break;
      default:
        errorMsg = error.message || 'Unknown geolocation error.';
    }

    AppState.currentLocation.status = 'error';
    geoStatus.className = 'geo-status-indicator error';
    geoStatus.textContent = `⚠ ${errorMsg}`;
    showToast(errorMsg, 'error');

    // Automatically reveal manual coordinate entry so user can still record incident
    document.getElementById('manualCoordsContainer').style.display = 'grid';
  }
}

// =============================================================================
// 6. TASK 5: INDEXEDDB (Promise Wrappers, Migration & P3 Bulk Insert)
// =============================================================================
function initIndexedDB(version = 1) {
  return new Promise((resolve, reject) => {
    AppState.dbVersion = version;
    const dbName = AppState.P4; // e.g. astraresq_247
    console.log(`[IndexedDB] Opening database: ${dbName} (v${version})`);

    const request = indexedDB.open(dbName, version);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      const oldVersion = event.oldVersion;
      console.log(`[IndexedDB] Upgrade needed from v${oldVersion} to v${event.newVersion}`);

      let store;
      if (!db.objectStoreNames.contains('incidents')) {
        store = db.createObjectStore('incidents', { keyPath: 'id' });
      } else {
        store = event.target.transaction.objectStore('incidents');
      }

      // 1. Mandatory index based on assignment rule: Category if R is even, Timestamp if R is odd
      const isEven = (AppState.R % 2 === 0);
      if (isEven) {
        if (!store.indexNames.contains('categoryIndex')) {
          store.createIndex('categoryIndex', 'category', { unique: false });
        }
      } else {
        if (!store.indexNames.contains('timestampIndex')) {
          store.createIndex('timestampIndex', 'timestamp', { unique: false });
        }
      }

      // 2. Second useful index: Priority & Response Time
      if (!store.indexNames.contains('priorityIndex')) {
        store.createIndex('priorityIndex', 'priority', { unique: false });
      }
      if (!store.indexNames.contains('responseTimeIndex')) {
        store.createIndex('responseTimeIndex', 'simulatedResponseTime', { unique: false });
      }

      // Version 2 Genuine Migration: add severity & composite index
      if (event.newVersion >= 2) {
        if (!store.indexNames.contains('severityIndex')) {
          store.createIndex('severityIndex', 'severity', { unique: false });
          console.log('[IndexedDB Migration] Created severityIndex in v2');
        }
        if (!store.indexNames.contains('priority_category')) {
          store.createIndex('priority_category', ['priority', 'category'], { unique: false });
          console.log('[IndexedDB Migration] Created composite priority_category index in v2');
        }
      }
    };

    request.onsuccess = (event) => {
      AppState.db = event.target.result;
      console.log(`[IndexedDB] Database ${dbName} opened successfully`);
      resolve(AppState.db);
    };

    request.onerror = (event) => {
      console.error('[IndexedDB] Database open error:', event.target.error);
      reject(event.target.error);
    };
  });
}

function idbAddIncident(incident) {
  return new Promise((resolve, reject) => {
    const tx = AppState.db.transaction(['incidents'], 'readwrite');
    const store = tx.objectStore('incidents');
    const req = store.add(incident);

    req.onsuccess = () => resolve(incident);
    req.onerror = (e) => reject(e.target.error);
  });
}

function idbGetAllIncidents() {
  return new Promise((resolve, reject) => {
    if (!AppState.db) {
      resolve([]);
      return;
    }
    const tx = AppState.db.transaction(['incidents'], 'readonly');
    const store = tx.objectStore('incidents');
    const req = store.getAll();

    req.onsuccess = () => resolve(req.result || []);
    req.onerror = (e) => reject(e.target.error);
  });
}

function idbDeleteIncident(id) {
  return new Promise((resolve, reject) => {
    const tx = AppState.db.transaction(['incidents'], 'readwrite');
    const store = tx.objectStore('incidents');
    const req = store.delete(id);

    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e.target.error);
  });
}

function idbUpdateIncident(incident) {
  return new Promise((resolve, reject) => {
    const tx = AppState.db.transaction(['incidents'], 'readwrite');
    const store = tx.objectStore('incidents');
    const req = store.put(incident);

    req.onsuccess = () => resolve(incident);
    req.onerror = (e) => reject(e.target.error);
  });
}

function idbClearAllIncidents() {
  return new Promise((resolve, reject) => {
    const tx = AppState.db.transaction(['incidents'], 'readwrite');
    const store = tx.objectStore('incidents');
    const req = store.clear();

    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e.target.error);
  });
}

// Date-Range Query using IDBKeyRange on the timestamp index
function idbQueryDateRange(startDateStr, endDateStr) {
  return new Promise((resolve, reject) => {
    const tx = AppState.db.transaction(['incidents'], 'readonly');
    const store = tx.objectStore('incidents');

    // Check if timestamp index exists; if not, query all and filter in memory
    if (!store.indexNames.contains('timestampIndex')) {
      const req = store.getAll();
      req.onsuccess = () => {
        const filtered = (req.result || []).filter(item => {
          const t = item.timestamp.split('T')[0];
          return t >= startDateStr && t <= endDateStr;
        });
        resolve(filtered);
      };
      req.onerror = (e) => reject(e.target.error);
      return;
    }

    const index = store.index('timestampIndex');
    const keyRange = IDBKeyRange.bound(startDateStr + 'T00:00:00.000Z', endDateStr + 'T23:59:59.999Z');
    const results = [];
    const req = index.openCursor(keyRange);

    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        results.push(cursor.value);
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    req.onerror = (e) => reject(e.target.error);
  });
}

// Generate Exactly P3 Synthetic Records in ONE Bulk Readwrite Transaction
async function generateP3SyntheticRecords() {
  const count = AppState.P3;
  const perfContainer = document.getElementById('synthPerfMetrics');
  perfContainer.textContent = `Generating ${count} synthetic records around Bangalore grid (12.9716°N, 77.5946°E)...`;

  const categories = [
    'Cardiac emergency',
    'Road traffic accident',
    'Respiratory emergency',
    'Trauma',
    'General medical emergency'
  ];
  const priorities = ['P1 - Critical', 'P2 - High', 'P3 - Medium', 'P4 - Low'];

  // Base Reference Location: Bangalore Center
  const baseLat = 12.9716;
  const baseLon = 77.5946;

  const records = [];
  const nowMs = Date.now();

  for (let i = 1; i <= count; i++) {
    // Generate synthetic jitter coordinates (~ 5km radius)
    const latOffset = (Math.random() - 0.5) * 0.09;
    const lonOffset = (Math.random() - 0.5) * 0.09;
    const cat = categories[Math.floor(Math.random() * categories.length)];
    const prio = priorities[Math.floor(Math.random() * priorities.length)];
    const sev = Math.floor(Math.random() * 10) + 1;
    // Log-normal or varied simulated response time (3 to 25 mins)
    const respTime = Number((3.5 + Math.random() * 14 + (cat === 'Cardiac emergency' ? -1 : 2)).toFixed(1));

    // Stagger timestamps across past 7 days
    const incidentTime = new Date(nowMs - Math.floor(Math.random() * 7 * 86400000)).toISOString();

    records.push({
      id: `SYNTH-${AppState.R}-${String(i).padStart(5, '0')}`,
      timestamp: incidentTime,
      category: cat,
      severity: sev,
      priority: prio,
      simulatedResponseTime: respTime,
      latitude: Number((baseLat + latOffset).toFixed(5)),
      longitude: Number((baseLon + lonOffset).toFixed(5)),
      accuracy: Math.floor(10 + Math.random() * 25),
      locationStatus: 'captured',
      description: `[SYNTHETIC SIMULATION] Auto-generated emergency call #${i}. Scenario testing payload for P1/P2 benchmark.`,
      isSynthetic: true,
      ambulanceId: null,
      incidentStatus: 'Queued'
    });
  }

  // Measure Bulk Insertion Performance
  const startTime = performance.now();

  const tx = AppState.db.transaction(['incidents'], 'readwrite');
  const store = tx.objectStore('incidents');

  for (let i = 0; i < records.length; i++) {
    store.put(records[i]);
  }

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      const elapsedMs = (performance.now() - startTime).toFixed(2);
      perfContainer.textContent = `✓ Bulk Insertion Complete: Exactly ${count} synthetic records inserted into '${AppState.P4}' in ${elapsedMs} ms (${(count / (elapsedMs / 1000)).toFixed(0)} records/sec).`;
      showToast(`P3 Complete: Inserted ${count} synthetic records in ${elapsedMs}ms!`, 'success');
      loadIncidentsFromDB();
      resolve(count);
    };
    tx.onerror = (e) => {
      perfContainer.textContent = `Bulk insertion error: ${e.target.error}`;
      reject(e.target.error);
    };
  });
}

// Genuine IndexedDB v2 Migration Trigger
async function executeIDBv2Migration() {
  if (AppState.db) {
    AppState.db.close();
  }
  try {
    await initIndexedDB(2);
    document.getElementById('idbUpgradeStatus').textContent = '✓ Migrated to DB Version 2 (severityIndex & composite index active)';
    showToast(`IndexedDB ${AppState.P4} upgraded to Version 2!`, 'success');
  } catch (err) {
    showToast('IDB migration failed: ' + err.message, 'error');
  }
}

// =============================================================================
// 7. TASK 6: WEB WORKER & MULTITHREADING (P1 Analysis)
// =============================================================================
function initWebWorker() {
  if (AppState.worker) {
    AppState.worker.terminate();
  }

  AppState.worker = new Worker('worker.js');

  AppState.worker.onmessage = (event) => {
    const data = event.data;
    if (!data) return;

    if (data.type === 'PROGRESS') {
      const progressBar = document.getElementById('workerProgressBar');
      const percentText = document.getElementById('workerPercentText');
      const statusText = document.getElementById('workerStatusText');

      progressBar.style.width = `${data.percent}%`;
      percentText.textContent = `${data.percent}%`;
      statusText.textContent = data.statusText;
    }

    if (data.type === 'COMPLETE') {
      AppState.isWorkerRunning = false;
      document.getElementById('btnRunWorker').disabled = false;
      document.getElementById('btnCancelWorker').disabled = true;

      AppState.lastAnalysisResults = data.results;
      AppState.benchmarkWorkerTime = data.metrics.executionTimeMs;

      document.getElementById('workerTime').textContent = `${data.metrics.executionTimeMs} ms`;
      document.getElementById('workerProgressBar').style.width = '100%';
      document.getElementById('workerPercentText').textContent = '100%';
      document.getElementById('workerStatusText').textContent = 
        `Analysis Complete: ${data.metrics.algorithmName} processed ${data.metrics.recordCount} records in ${data.metrics.executionTimeMs} ms.`;

      showToast(`Worker finished P1 analysis in ${data.metrics.executionTimeMs}ms!`, 'success');

      // Update Smart Response Engine & Canvas with findings
      updateSmartResponseEngine();
      renderCanvasChart();
    }

    if (data.type === 'ERROR') {
      AppState.isWorkerRunning = false;
      document.getElementById('btnRunWorker').disabled = false;
      document.getElementById('btnCancelWorker').disabled = true;
      document.getElementById('workerStatusText').textContent = `Error: ${data.error}`;
      showToast('Worker execution error: ' + data.error, 'error');
    }
  };

  AppState.worker.onerror = (err) => {
    console.error('[WebWorker] Uncaught worker error:', err);
    AppState.isWorkerRunning = false;
    document.getElementById('btnRunWorker').disabled = false;
    document.getElementById('btnCancelWorker').disabled = true;
  };
}

function runAnalysisInWorker() {
  if (AppState.incidents.length === 0) {
    showToast('No incidents to analyze. Register an incident or generate P3 data.', 'error');
    return;
  }

  AppState.isWorkerRunning = true;
  document.getElementById('btnRunWorker').disabled = true;
  document.getElementById('btnCancelWorker').disabled = false;
  document.getElementById('workerProgressBar').style.width = '0%';
  document.getElementById('workerPercentText').textContent = '0%';
  document.getElementById('workerStatusText').textContent = 'Dispatching incidents payload to Web Worker...';

  AppState.worker.postMessage({
    action: 'ANALYZE',
    incidents: AppState.incidents,
    R: AppState.R,
    P1: AppState.P1,
    warningThreshold: AppState.settings.warningThreshold
  });
}

function cancelWebWorker() {
  if (AppState.worker && AppState.isWorkerRunning) {
    AppState.worker.terminate();
    AppState.isWorkerRunning = false;
    document.getElementById('btnRunWorker').disabled = false;
    document.getElementById('btnCancelWorker').disabled = true;
    document.getElementById('workerProgressBar').style.width = '0%';
    document.getElementById('workerStatusText').textContent = 'Analysis canceled by user (worker.terminate()).';
    showToast('Web Worker execution terminated.', 'error');
    initWebWorker(); // Re-initialize fresh worker instance
  }
}

// Run Identical Algorithm on Main Thread for Performance Benchmark Comparison
function runAnalysisOnMainThread() {
  if (AppState.incidents.length === 0) {
    showToast('No incidents to analyze.', 'error');
    return;
  }

  showToast('Running benchmark on Main Thread (UI may briefly lock)...', 'warning');
  const startTime = performance.now();

  const total = AppState.incidents.length;
  const activeP1 = AppState.P1 % 3;

  // Execute identical algorithm locally
  if (activeP1 === 0) {
    // Proximity clustering
    const D = 50 + AppState.R;
    let clusterCount = 0;
    for (let i = 0; i < Math.min(total, 500); i++) {
      for (let j = i + 1; j < Math.min(total, 500); j++) {
        const dLat = (AppState.incidents[j].latitude - AppState.incidents[i].latitude) * 111000;
        const dLon = (AppState.incidents[j].longitude - AppState.incidents[i].longitude) * 111000;
        if (Math.sqrt(dLat * dLat + dLon * dLon) <= D) clusterCount++;
      }
    }
  } else if (activeP1 === 1) {
    // Rolling statistics
    const W = 3 + (AppState.R % 5);
    for (let i = 0; i < total; i++) {
      const slice = AppState.incidents.slice(Math.max(0, i - W + 1), i + 1);
      const sum = slice.reduce((acc, curr) => acc + (Number(curr.simulatedResponseTime) || 0), 0);
      const avg = sum / slice.length;
    }
  } else if (activeP1 === 2) {
    // Z-Score Anomaly
    const sum = AppState.incidents.reduce((acc, curr) => acc + (Number(curr.simulatedResponseTime) || 0), 0);
    const mean = sum / total;
    const varSum = AppState.incidents.reduce((acc, curr) => acc + Math.pow((Number(curr.simulatedResponseTime) || 0) - mean, 2), 0);
    const stdDev = Math.sqrt(varSum / total) || 0.001;
    const T = 1.5 + 0.25 * (AppState.R % 5);
    const anomalies = AppState.incidents.filter(inc => Math.abs((Number(inc.simulatedResponseTime) - mean) / stdDev) > T);
  }

  const elapsed = (performance.now() - startTime).toFixed(2);
  AppState.benchmarkMainThreadTime = elapsed;
  document.getElementById('mainThreadTime').textContent = `${elapsed} ms`;
  showToast(`Main Thread execution complete in ${elapsed}ms! Note UI responsiveness advantages of Worker.`, 'success');
}

// =============================================================================
// 8. TASK 7: NATIVE CANVAS 2D VISUAL ANALYTICS (P2)
// =============================================================================
function renderCanvasChart() {
  const canvas = document.getElementById('analyticsCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // Handle devicePixelRatio scaling for ultra-crisp display on retina screens
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const width = rect.width || 800;
  const height = 360;

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  // Clear Canvas Hit Regions
  AppState.canvasHitRegions = [];

  // Theme Colors
  const theme = AppState.settings.canvasTheme;
  let bgFill = '#0a1324';
  let primaryColor = '#00e5ff';
  let accentRed = '#ff2e4d';
  let accentAmber = '#f59e0b';
  let textColor = '#f8fafc';
  let gridColor = 'rgba(56, 189, 248, 0.12)';

  if (theme === 'high-contrast') {
    bgFill = '#000000';
    primaryColor = '#00ffff';
    accentRed = '#ff0033';
    textColor = '#ffffff';
    gridColor = 'rgba(255, 255, 255, 0.3)';
  } else if (theme === 'radar-green') {
    bgFill = '#051b11';
    primaryColor = '#10b981';
    accentRed = '#ef4444';
    textColor = '#34d399';
    gridColor = 'rgba(16, 185, 129, 0.18)';
  }

  // Draw Background
  ctx.fillStyle = bgFill;
  ctx.fillRect(0, 0, width, height);

  // Active chart based on P2 (or user select override)
  const chartType = parseInt(document.getElementById('chartTypeSelect').value, 10);
  const data = AppState.incidents;

  if (data.length === 0) {
    ctx.fillStyle = textColor;
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No incident telemetry available. Register incidents or generate P3 synthetic records.', width / 2, height / 2);
    return;
  }

  // ---------------------------------------------------------------------------
  // P2 = 0: Bar Chart by Incident Category
  // ---------------------------------------------------------------------------
  if (chartType === 0) {
    renderBarChart(ctx, width, height, data, { textColor, primaryColor, accentRed, gridColor });
  }
  // ---------------------------------------------------------------------------
  // P2 = 1: Timeline Line Chart over Time
  // ---------------------------------------------------------------------------
  else if (chartType === 1) {
    renderLineChart(ctx, width, height, data, { textColor, primaryColor, accentRed, gridColor });
  }
  // ---------------------------------------------------------------------------
  // P2 = 2: Geographical Scatter Map Coloured by P1 Results
  // ---------------------------------------------------------------------------
  else if (chartType === 2) {
    renderScatterMap(ctx, width, height, data, { textColor, primaryColor, accentRed, gridColor });
  }
  // ---------------------------------------------------------------------------
  // P2 = 3: Donut Chart by Category
  // ---------------------------------------------------------------------------
  else if (chartType === 3) {
    renderDonutChart(ctx, width, height, data, { textColor, primaryColor, accentRed, accentAmber, gridColor });
  }
}

// Implementation: P2=0 Bar Chart
function renderBarChart(ctx, width, height, incidents, colors) {
  const categories = [
    'Cardiac emergency',
    'Road traffic accident',
    'Respiratory emergency',
    'Trauma',
    'General medical emergency'
  ];

  const counts = {};
  categories.forEach(c => counts[c] = 0);
  incidents.forEach(inc => {
    if (counts[inc.category] !== undefined) counts[inc.category]++;
  });

  const maxCount = Math.max(...Object.values(counts), 1);
  const padding = { top: 40, right: 30, bottom: 65, left: 60 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  // Chart Title
  ctx.fillStyle = colors.textColor;
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('INCIDENT FREQUENCY BY CATEGORY (P2 = 0 BAR CHART)', padding.left, 24);

  // Y-Axis Grid Lines & Labels
  ctx.font = '11px monospace';
  ctx.textAlign = 'right';
  ctx.strokeStyle = colors.gridColor;
  ctx.lineWidth = 1;

  for (let step = 0; step <= 4; step++) {
    const yVal = Math.round((maxCount / 4) * step);
    const yPos = padding.top + chartH - (chartH / 4) * step;
    
    ctx.beginPath();
    ctx.moveTo(padding.left, yPos);
    ctx.lineTo(width - padding.right, yPos);
    ctx.stroke();

    ctx.fillStyle = colors.textColor;
    ctx.fillText(String(yVal), padding.left - 8, yPos + 4);
  }

  // Draw Bars
  const barWidth = Math.min(50, (chartW / categories.length) * 0.65);
  const stepW = chartW / categories.length;

  categories.forEach((cat, idx) => {
    const count = counts[cat];
    const barH = (count / maxCount) * chartH;
    const x = padding.left + idx * stepW + (stepW - barWidth) / 2;
    const y = padding.top + chartH - barH;

    // Gradient bar fill
    const grad = ctx.createLinearGradient(x, y, x, y + barH);
    grad.addColorStop(0, cat === 'Cardiac emergency' ? colors.accentRed : colors.primaryColor);
    grad.addColorStop(1, 'rgba(14, 165, 233, 0.2)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, barWidth, barH);

    // Bar border
    ctx.strokeStyle = cat === 'Cardiac emergency' ? colors.accentRed : colors.primaryColor;
    ctx.strokeRect(x, y, barWidth, barH);

    // Value label
    ctx.fillStyle = colors.textColor;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(count), x + barWidth / 2, y - 5);

    // Category Label (Abbreviated if needed)
    ctx.save();
    ctx.translate(x + barWidth / 2, padding.top + chartH + 18);
    ctx.rotate(-0.25);
    ctx.font = '10px system-ui';
    ctx.fillText(cat.split(' ')[0], 0, 0);
    ctx.restore();

    // Register Hit Region for click/hover
    AppState.canvasHitRegions.push({
      x, y, w: barWidth, h: barH,
      data: {
        title: cat,
        details: `${count} total recorded incidents (${((count / incidents.length) * 100).toFixed(1)}%)`
      }
    });
  });
}

// Implementation: P2=1 Timeline Line Chart
function renderLineChart(ctx, width, height, incidents, colors) {
  const padding = { top: 40, right: 30, bottom: 45, left: 60 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  // Sort incidents by timestamp
  const sorted = [...incidents]
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    .slice(-40); // Last 40 points

  const maxResp = Math.max(...sorted.map(s => Number(s.simulatedResponseTime) || 0), 20);

  // Title
  ctx.fillStyle = colors.textColor;
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('RESPONSE TIME CHRONOLOGY (P2 = 1 LINE CHART)', padding.left, 24);

  // Y-Axis Grid
  ctx.font = '11px monospace';
  ctx.textAlign = 'right';
  ctx.strokeStyle = colors.gridColor;

  for (let step = 0; step <= 4; step++) {
    const val = (maxResp / 4) * step;
    const yPos = padding.top + chartH - (chartH / 4) * step;
    ctx.beginPath();
    ctx.moveTo(padding.left, yPos);
    ctx.lineTo(width - padding.right, yPos);
    ctx.stroke();

    ctx.fillStyle = colors.textColor;
    ctx.fillText(`${val.toFixed(0)}m`, padding.left - 8, yPos + 4);
  }

  // Draw Line
  if (sorted.length < 2) return;
  const stepX = chartW / (sorted.length - 1);

  ctx.beginPath();
  sorted.forEach((inc, i) => {
    const val = Number(inc.simulatedResponseTime) || 0;
    const x = padding.left + i * stepX;
    const y = padding.top + chartH - (val / maxResp) * chartH;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = colors.primaryColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Draw Points & Hit Testing
  sorted.forEach((inc, i) => {
    const val = Number(inc.simulatedResponseTime) || 0;
    const x = padding.left + i * stepX;
    const y = padding.top + chartH - (val / maxResp) * chartH;
    const isHighLatency = val > AppState.settings.warningThreshold;

    ctx.beginPath();
    ctx.arc(x, y, isHighLatency ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = isHighLatency ? colors.accentRed : colors.primaryColor;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();

    AppState.canvasHitRegions.push({
      x: x - 6, y: y - 6, w: 12, h: 12,
      data: {
        title: `${inc.id} (${inc.category})`,
        details: `Sim Response Time: ${val}m | Priority: ${inc.priority}`
      }
    });
  });
}

// Implementation: P2=2 Geo Scatter Map
function renderScatterMap(ctx, width, height, incidents, colors) {
  const padding = { top: 40, right: 30, bottom: 40, left: 60 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  // Title
  ctx.fillStyle = colors.textColor;
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('GEOGRAPHIC RADAR GRID (P2 = 2 SCATTER MAP - BANGALORE)', padding.left, 24);

  // Geographic bounds around Bangalore
  const minLat = 12.85, maxLat = 13.10;
  const minLon = 77.45, maxLon = 77.75;

  // Radar Grid Lines
  ctx.strokeStyle = colors.gridColor;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 6; i++) {
    const x = padding.left + (chartW / 6) * i;
    const y = padding.top + (chartH / 6) * i;
    ctx.beginPath(); ctx.moveTo(x, padding.top); ctx.lineTo(x, height - padding.bottom); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(padding.left, y); ctx.lineTo(width - padding.right, y); ctx.stroke();
  }

  // Draw Incidents as Geocoded Points
  incidents.slice(0, 400).forEach(inc => {
    const lat = inc.latitude || 12.9716;
    const lon = inc.longitude || 77.5946;

    const x = padding.left + ((lon - minLon) / (maxLon - minLon)) * chartW;
    const y = padding.top + chartH - ((lat - minLat) / (maxLat - minLat)) * chartH;

    let pointColor = colors.primaryColor;
    if (inc.priority === 'P1 - Critical') pointColor = colors.accentRed;
    else if (inc.priority === 'P2 - High') pointColor = '#f59e0b';

    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = pointColor;
    ctx.fill();

    AppState.canvasHitRegions.push({
      x: x - 6, y: y - 6, w: 12, h: 12,
      data: {
        title: `${inc.id} [${inc.priority}]`,
        details: `Coords: (${lat.toFixed(4)}, ${lon.toFixed(4)}) | Category: ${inc.category}`
      }
    });
  });
}

// Implementation: P2=3 Donut Chart
function renderDonutChart(ctx, width, height, incidents, colors) {
  const categories = [
    'Cardiac emergency',
    'Road traffic accident',
    'Respiratory emergency',
    'Trauma',
    'General medical emergency'
  ];

  const catColors = [
    colors.accentRed,
    '#f59e0b',
    colors.primaryColor,
    '#8b5cf6',
    '#10b981'
  ];

  const counts = {};
  categories.forEach(c => counts[c] = 0);
  incidents.forEach(inc => {
    if (counts[inc.category] !== undefined) counts[inc.category]++;
  });

  const total = incidents.length;
  const centerX = width * 0.42;
  const centerY = height * 0.54;
  const outerRadius = Math.min(centerX, centerY) * 0.78;
  const innerRadius = outerRadius * 0.55;

  // Title
  ctx.fillStyle = colors.textColor;
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('PRIORITY CATEGORY DISTRIBUTION (P2 = 3 DONUT CHART)', 40, 24);

  let currentAngle = -Math.PI / 2;

  categories.forEach((cat, idx) => {
    const count = counts[cat];
    const sliceAngle = total > 0 ? (count / total) * (Math.PI * 2) : 0;
    if (sliceAngle === 0) return;

    ctx.beginPath();
    ctx.arc(centerX, centerY, outerRadius, currentAngle, currentAngle + sliceAngle);
    ctx.arc(centerX, centerY, innerRadius, currentAngle + sliceAngle, currentAngle, true);
    ctx.closePath();

    ctx.fillStyle = catColors[idx];
    ctx.fill();
    ctx.strokeStyle = '#050b14';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Hit Testing using Angular Bounds
    AppState.canvasHitRegions.push({
      isDonut: true,
      centerX, centerY, innerRadius, outerRadius,
      startAngle: currentAngle,
      endAngle: currentAngle + sliceAngle,
      data: {
        title: cat,
        details: `${count} calls (${((count / total) * 100).toFixed(1)}% of total)`
      }
    });

    currentAngle += sliceAngle;
  });

  // Center KPI Text
  ctx.fillStyle = colors.textColor;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(total), centerX, centerY + 2);
  ctx.font = '10px system-ui';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('INCIDENTS', centerX, centerY + 18);

  // Legend
  const legendX = width * 0.72;
  let legendY = height * 0.28;

  categories.forEach((cat, idx) => {
    const count = counts[cat];
    const pct = total > 0 ? ((count / total) * 100).toFixed(1) : '0';

    ctx.fillStyle = catColors[idx];
    ctx.fillRect(legendX, legendY - 10, 12, 12);

    ctx.fillStyle = colors.textColor;
    ctx.font = '11px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(`${cat.split(' ')[0]} (${pct}%)`, legendX + 18, legendY);

    legendY += 26;
  });
}

// Canvas Hit-Testing (Hover & Click Tooltip)
function initCanvasHitTesting() {
  const canvas = document.getElementById('analyticsCanvas');
  const tooltip = document.getElementById('canvasTooltip');

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    let match = null;

    for (const region of AppState.canvasHitRegions) {
      if (region.isDonut) {
        const dx = mouseX - region.centerX;
        const dy = mouseY - region.centerY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist >= region.innerRadius && dist <= region.outerRadius) {
          let angle = Math.atan2(dy, dx);
          // Normalize angle matching startAngle
          let start = region.startAngle;
          let end = region.endAngle;
          while (angle < start) angle += Math.PI * 2;
          if (angle >= start && angle <= end) {
            match = region;
            break;
          }
        }
      } else {
        if (mouseX >= region.x && mouseX <= region.x + region.w &&
            mouseY >= region.y && mouseY <= region.y + region.h) {
          match = region;
          break;
        }
      }
    }

    if (match) {
      tooltip.style.display = 'block';
      tooltip.style.left = `${mouseX + 15}px`;
      tooltip.style.top = `${mouseY + 10}px`;
      tooltip.innerHTML = `<strong>${match.data.title}</strong><br><span style="color: var(--accent-cyan);">${match.data.details}</span>`;
      document.getElementById('canvasHitTestInfo').textContent = `${match.data.title} selected`;
    } else {
      tooltip.style.display = 'none';
      document.getElementById('canvasHitTestInfo').textContent = 'Hover or click canvas elements for incident details';
    }
  });

  canvas.addEventListener('mouseleave', () => {
    tooltip.style.display = 'none';
  });
}

// Export Canvas as PNG
function exportCanvasPNG() {
  const canvas = document.getElementById('analyticsCanvas');
  const link = document.createElement('a');
  link.download = `AstraResQ-P2-Analytics-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('Canvas telemetry exported as high-resolution PNG.', 'success');
}

// =============================================================================
// 9. SIMULATED AMBULANCE FLEET & SMART RESPONSE INSIGHT ENGINE
// =============================================================================
function renderAmbulanceFleet() {
  const container = document.getElementById('ambulanceFleetGrid');
  container.innerHTML = '';

  let availableCount = 0;

  AppState.ambulances.forEach((amb) => {
    if (amb.status === 'Available') availableCount++;

    const card = document.createElement('div');
    const statusClass = amb.status.toLowerCase().replace(' ', '-');
    card.className = `ambulance-card ${statusClass}`;

    card.innerHTML = `
      <div class="ambulance-header">
        <span>${amb.id}: ${amb.name}</span>
        <span class="queue-badge ${amb.status === 'Available' ? 'badge-p4' : 'badge-p1'}">${amb.status}</span>
      </div>
      <div style="font-size: 0.75rem; color: var(--text-muted);">
        <div>Base Station: <strong>${amb.location}</strong></div>
        <div>Assigned Incident: <strong>${amb.assignedIncidentId || 'None (Standby)'}</strong></div>
        <div>Completed Runs: <strong>${amb.completedTrips}</strong></div>
      </div>
      <div style="display: flex; gap: 0.4rem; margin-top: 0.2rem;">
        ${amb.status !== 'Available' ? `
          <button class="btn btn-outline btn-sm btn-release-amb" data-amb-id="${amb.id}">
            Release to Base
          </button>
        ` : `
          <span style="font-size: 0.72rem; color: var(--accent-green);">Ready for priority dispatch</span>
        `}
      </div>
    `;

    container.appendChild(card);
  });

  document.getElementById('kpiAvailableAmbulances').textContent = `${availableCount} / ${AppState.ambulances.length}`;
  const fleetPct = Math.round((availableCount / AppState.ambulances.length) * 100);
  document.getElementById('kpiFleetStatus').textContent = `Fleet Ready (${fleetPct}%)`;

  // Attach Release Buttons
  container.querySelectorAll('.btn-release-amb').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const ambId = e.target.getAttribute('data-amb-id');
      releaseAmbulance(ambId);
    });
  });
}

function assignAmbulanceToIncident(incidentId) {
  const available = AppState.ambulances.find(a => a.status === 'Available');
  if (!available) {
    showToast('No simulated ambulances currently available! Wait for unit release.', 'error');
    return;
  }

  available.status = 'Dispatched';
  available.assignedIncidentId = incidentId;
  available.completedTrips++;

  // Update incident status in DB
  const inc = AppState.incidents.find(i => i.id === incidentId);
  if (inc) {
    inc.ambulanceId = available.id;
    inc.incidentStatus = 'Dispatched';
    idbUpdateIncident(inc);
  }

  showToast(`Simulated Unit ${available.id} dispatched to ${incidentId}!`, 'success');
  renderAmbulanceFleet();
  renderPriorityQueue();
  updateSmartResponseEngine();
}

function releaseAmbulance(ambId) {
  const amb = AppState.ambulances.find(a => a.id === ambId);
  if (!amb) return;

  const prevIncidentId = amb.assignedIncidentId;
  amb.status = 'Available';
  amb.assignedIncidentId = null;

  if (prevIncidentId) {
    const inc = AppState.incidents.find(i => i.id === prevIncidentId);
    if (inc) {
      inc.incidentStatus = 'Resolved (Sim)';
      idbUpdateIncident(inc);
    }
  }

  showToast(`Simulated Unit ${amb.id} cleared and returned to base.`, 'success');
  renderAmbulanceFleet();
  renderPriorityQueue();
  updateSmartResponseEngine();
}

// Priority Queue Sorting according to Educational Simulation Priority Rules:
// P1 - Critical > P2 - High > P3 - Medium > P4 - Low, then by severity descending
function renderPriorityQueue() {
  const container = document.getElementById('priorityQueueContainer');
  const pendingIncidents = AppState.incidents.filter(i => i.incidentStatus !== 'Resolved (Sim)');

  document.getElementById('queuePendingCount').textContent = `${pendingIncidents.length} Pending`;

  if (pendingIncidents.length === 0) {
    container.innerHTML = `<p style="text-align: center; padding: 1.5rem; color: var(--text-muted);">No pending emergency incidents in queue.</p>`;
    return;
  }

  const priorityWeights = {
    'P1 - Critical': 4,
    'P2 - High': 3,
    'P3 - Medium': 2,
    'P4 - Low': 1
  };

  const sorted = [...pendingIncidents].sort((a, b) => {
    const wA = priorityWeights[a.priority] || 0;
    const wB = priorityWeights[b.priority] || 0;
    if (wB !== wA) return wB - wA;
    return (b.severity || 0) - (a.severity || 0);
  }).slice(0, 8); // Top 8 in queue

  container.innerHTML = '';
  sorted.forEach(inc => {
    const item = document.createElement('div');
    const pClass = inc.priority ? inc.priority.substring(0, 2).toLowerCase() : 'p3';
    item.className = `queue-item ${pClass}`;

    item.innerHTML = `
      <div class="queue-item-header">
        <span style="font-weight: 700; font-size: 0.85rem;">${inc.id}</span>
        <span class="queue-badge badge-${pClass}">${inc.priority}</span>
      </div>
      <div style="font-size: 0.8rem; color: var(--text-main);">
        <strong>${inc.category}</strong> (Severity: ${inc.severity}/10)
      </div>
      <div class="queue-meta">
        <span>ETA: <strong>${inc.simulatedResponseTime}m</strong></span>
        <span>Status: <strong>${inc.incidentStatus || 'Pending'}</strong></span>
      </div>
      <div class="queue-actions">
        ${!inc.ambulanceId ? `
          <button class="btn btn-danger btn-sm btn-dispatch" data-id="${inc.id}">
            &#128657; Dispatch Ambulance
          </button>
        ` : `
          <span style="font-size: 0.72rem; color: var(--accent-cyan);">Assigned: ${inc.ambulanceId}</span>
        `}
      </div>
    `;

    container.appendChild(item);
  });

  // Attach dispatch buttons
  container.querySelectorAll('.btn-dispatch').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const id = e.target.getAttribute('data-id');
      assignAmbulanceToIncident(id);
    });
  });
}

// Section 14 Innovation: Smart Response Insight Engine
function updateSmartResponseEngine() {
  const data = AppState.incidents;
  if (data.length === 0) return;

  // 1. Identify incidents with unusually long response times (> warningThreshold)
  const warnLimit = AppState.settings.warningThreshold;
  const highLatency = data.filter(inc => Number(inc.simulatedResponseTime) > warnLimit);
  document.getElementById('insightLatencyCount').textContent = String(highLatency.length);

  // 2. Proximity clusters (from P1 results if available)
  let clusterCount = 0;
  if (AppState.lastAnalysisResults && AppState.lastAnalysisResults.totalClusters !== undefined) {
    clusterCount = AppState.lastAnalysisResults.totalClusters;
  }
  document.getElementById('insightClusterCount').textContent = String(clusterCount);

  // 3. Ambulance fleet workload utilization
  const activeDispatches = AppState.ambulances.filter(a => a.status !== 'Available').length;
  const utilization = Math.round((activeDispatches / AppState.ambulances.length) * 100);
  document.getElementById('insightFleetUtilization').textContent = `${utilization}%`;

  // 4. Critical Case (P1) ratio
  const p1Count = data.filter(i => i.priority === 'P1 - Critical').length;
  const p1Ratio = ((p1Count / data.length) * 100).toFixed(1);
  document.getElementById('insightP1Ratio').textContent = `${p1Ratio}%`;

  // 5. Educational efficiency synthesis
  const summaryElem = document.getElementById('insightSummaryText');
  let insightNote = `System evaluating ${data.length} total incidents. `;

  if (highLatency.length > 0) {
    insightNote += `Identified ${highLatency.length} cases exceeding the ${warnLimit}m latency limit. `;
  }
  if (clusterCount > 0) {
    insightNote += `Detected ${clusterCount} geographic incident clusters in Bangalore. Recommend pre-positioning ALS units IND-101 / KOR-102 at corridor intersections. `;
  }
  if (utilization >= 65) {
    insightNote += `High fleet utilization (${utilization}%). Consider queuing non-critical P4 transfers.`;
  } else {
    insightNote += `Fleet capacity nominal (${utilization}% active). Golden-hour compliance maintained.`;
  }

  summaryElem.textContent = insightNote;
}

// =============================================================================
// 10. INCIDENT DATA TABLE, FILTERS & PAGINATION
// =============================================================================
function applyIncidentFilters() {
  const search = AppState.activeFilter.search.toLowerCase();
  const cat = AppState.activeFilter.category;
  const prio = AppState.activeFilter.priority;
  const start = AppState.activeFilter.startDate;
  const end = AppState.activeFilter.endDate;

  AppState.filteredIncidents = AppState.incidents.filter(inc => {
    if (cat !== 'ALL' && inc.category !== cat) return false;
    if (prio !== 'ALL' && inc.priority !== prio) return false;
    if (search && !inc.id.toLowerCase().includes(search) && !inc.description.toLowerCase().includes(search)) return false;
    if (start && inc.timestamp.split('T')[0] < start) return false;
    if (end && inc.timestamp.split('T')[0] > end) return false;
    return true;
  });

  AppState.currentPage = 1;
  renderIncidentTable();
}

function renderIncidentTable() {
  const tbody = document.getElementById('incidentTableBody');
  const countDisplay = document.getElementById('historyRecordCount');
  const pageDisplay = document.getElementById('pageNumberDisplay');
  const paginationInfo = document.getElementById('paginationInfo');

  const totalFiltered = AppState.filteredIncidents.length;
  countDisplay.textContent = `${totalFiltered} Records`;

  if (totalFiltered === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: var(--text-muted);">No records matching current filters.</td></tr>`;
    paginationInfo.textContent = 'Showing 0 of 0 records';
    document.getElementById('btnPrevPage').disabled = true;
    document.getElementById('btnNextPage').disabled = true;
    return;
  }

  const totalPages = Math.ceil(totalFiltered / AppState.pageSize);
  const startIdx = (AppState.currentPage - 1) * AppState.pageSize;
  const pageItems = AppState.filteredIncidents.slice(startIdx, startIdx + AppState.pageSize);

  tbody.innerHTML = '';
  pageItems.forEach(inc => {
    const tr = document.createElement('tr');
    const pClass = inc.priority ? inc.priority.substring(0, 2).toLowerCase() : 'p3';

    tr.innerHTML = `
      <td class="font-mono"><strong>${inc.id}</strong></td>
      <td class="font-mono" style="font-size:0.75rem;">${inc.timestamp.substring(11, 19)}</td>
      <td>${inc.category}</td>
      <td><span class="queue-badge badge-${pClass}">${inc.priority}</span></td>
      <td class="font-mono">${inc.simulatedResponseTime}m</td>
      <td>${inc.severity}/10</td>
      <td style="font-size:0.75rem;">${inc.latitude ? `${inc.latitude.toFixed(2)}, ${inc.longitude.toFixed(2)}` : 'Manual/Pending'}</td>
      <td>
        <button class="btn btn-outline btn-sm btn-delete-inc" data-id="${inc.id}" title="Delete Record">
          &#128465;
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  paginationInfo.textContent = `Showing ${startIdx + 1}-${Math.min(startIdx + AppState.pageSize, totalFiltered)} of ${totalFiltered} records`;
  pageDisplay.textContent = `Page ${AppState.currentPage} of ${totalPages}`;

  document.getElementById('btnPrevPage').disabled = AppState.currentPage <= 1;
  document.getElementById('btnNextPage').disabled = AppState.currentPage >= totalPages;

  // Delete Action
  tbody.querySelectorAll('.btn-delete-inc').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.target.getAttribute('data-id');
      if (confirm(`Delete incident record ${id} from IndexedDB?`)) {
        await idbDeleteIncident(id);
        showToast(`Record ${id} deleted.`, 'success');
        loadIncidentsFromDB();
      }
    });
  });
}

async function loadIncidentsFromDB() {
  const incidents = await idbGetAllIncidents();
  AppState.incidents = incidents;
  AppState.filteredIncidents = [...incidents];

  // Update KPI counters
  document.getElementById('kpiTotalIncidents').textContent = String(incidents.length);
  const p1Count = incidents.filter(i => i.priority === 'P1 - Critical').length;
  const p2Count = incidents.filter(i => i.priority === 'P2 - High').length;
  document.getElementById('kpiCriticalIncidents').textContent = String(p1Count);
  document.getElementById('kpiHighIncidents').textContent = String(p2Count);

  if (incidents.length > 0) {
    const avg = (incidents.reduce((acc, c) => acc + (Number(c.simulatedResponseTime) || 0), 0) / incidents.length).toFixed(1);
    document.getElementById('kpiAvgResponseTime').textContent = `${avg} m`;
  } else {
    document.getElementById('kpiAvgResponseTime').textContent = '0.0 m';
  }

  applyIncidentFilters();
  renderPriorityQueue();
  renderAmbulanceFleet();
  updateSmartResponseEngine();
  renderCanvasChart();
}

// =============================================================================
// 11. FORM SUBMISSION & EVENT HANDLERS
// =============================================================================
function initFormHandlers() {
  const form = document.getElementById('incidentForm');

  // Input listeners for Session Storage Autosave (Draft on every change)
  ['incidentCategory', 'incidentSeverity', 'incidentPriority', 'simulatedResponseTime', 'incidentDescription', 'manualLat', 'manualLon']
    .forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => {
          if (id === 'incidentSeverity') {
            document.getElementById('severityDisplay').textContent = el.value;
          }
          saveIncidentDraft();
        });
      }
    });

  // Manual Coordinates Button Toggle
  document.getElementById('btnToggleManualCoords').addEventListener('click', () => {
    const container = document.getElementById('manualCoordsContainer');
    container.style.display = container.style.display === 'none' ? 'grid' : 'none';
  });

  // Location-Pending Fallback Button
  document.getElementById('btnLocationPending').addEventListener('click', () => {
    AppState.currentLocation = {
      latitude: null,
      longitude: null,
      accuracy: null,
      status: 'pending'
    };
    document.getElementById('geoLat').textContent = 'Pending';
    document.getElementById('geoLon').textContent = 'Pending';
    document.getElementById('geoAcc').textContent = '--';
    const status = document.getElementById('geoStatus');
    status.className = 'geo-status-indicator pending';
    status.textContent = 'Incident location flagged as Location Pending (Offline/Unavailable fallback).';
    showToast('Location set to Pending Fallback.', 'warning');
    saveIncidentDraft();
  });

  // GPS Capture Button
  document.getElementById('btnCaptureGPS').addEventListener('click', handleCaptureGPS);

  // Form Submit Handler
  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const category = document.getElementById('incidentCategory').value;
    const severity = parseInt(document.getElementById('incidentSeverity').value, 10);
    const priority = document.getElementById('incidentPriority').value;
    const respTime = parseFloat(document.getElementById('simulatedResponseTime').value);
    const description = document.getElementById('incidentDescription').value.trim();

    if (!description) {
      showToast('Please enter incident description / observations.', 'error');
      return;
    }

    // Determine Coordinates
    let lat = AppState.currentLocation.latitude;
    let lon = AppState.currentLocation.longitude;
    let acc = AppState.currentLocation.accuracy;
    let locStatus = AppState.currentLocation.status;

    // Check manual override inputs
    const manualLatVal = parseFloat(document.getElementById('manualLat').value);
    const manualLonVal = parseFloat(document.getElementById('manualLon').value);
    if (!isNaN(manualLatVal) && !isNaN(manualLonVal)) {
      lat = manualLatVal;
      lon = manualLonVal;
      acc = 50;
      locStatus = 'manual';
    }

    const newIncident = {
      id: `INC-${AppState.R}-${Date.now().toString().slice(-6)}`,
      timestamp: new Date().toISOString(),
      category,
      severity,
      priority,
      simulatedResponseTime: respTime,
      latitude: lat,
      longitude: lon,
      accuracy: acc,
      locationStatus: locStatus,
      description,
      isSynthetic: false,
      ambulanceId: null,
      incidentStatus: 'Queued'
    };

    try {
      await idbAddIncident(newIncident);
      recordSessionIncidentAdded();
      clearIncidentDraft();

      // Reset description and notify
      document.getElementById('incidentDescription').value = '';
      showToast(`Incident registered into ${AppState.P4}!`, 'success');

      // Reload from IndexedDB
      loadIncidentsFromDB();

    } catch (err) {
      showToast('Error saving incident to IndexedDB: ' + err.message, 'error');
    }
  });

  // Clear Form Button
  document.getElementById('btnClearForm').addEventListener('click', () => {
    form.reset();
    document.getElementById('severityDisplay').textContent = '7';
    clearIncidentDraft();
    showToast('Registration form reset.', 'success');
  });

  // Register Number R Apply Button
  document.getElementById('btnApplyR').addEventListener('click', () => {
    const val = document.getElementById('regNumberInput').value.trim();
    recalculateParameters(val);
  });

  // Generate P3 Synthetic Records Button
  document.getElementById('btnGenerateP3').addEventListener('click', async () => {
    const countVal = parseInt(document.getElementById('synthVolumeInput').value, 10);
    if (!isNaN(countVal) && countVal > 0) {
      AppState.P3 = countVal;
    }
    await generateP3SyntheticRecords();
  });

  // Clear DB Button
  document.getElementById('btnClearDB').addEventListener('click', async () => {
    if (confirm(`Clear all incident records from database '${AppState.P4}'?`)) {
      await idbClearAllIncidents();
      showToast('All incidents cleared from database.', 'success');
      loadIncidentsFromDB();
    }
  });

  // Web Worker Controls
  document.getElementById('btnRunWorker').addEventListener('click', runAnalysisInWorker);
  document.getElementById('btnCancelWorker').addEventListener('click', cancelWebWorker);
  document.getElementById('btnRunMainThread').addEventListener('click', runAnalysisOnMainThread);

  // Canvas Controls
  document.getElementById('chartTypeSelect').addEventListener('change', renderCanvasChart);
  document.getElementById('btnExportPNG').addEventListener('click', exportCanvasPNG);

  // Settings Modal Controls
  const modal = document.getElementById('settingsModal');
  document.getElementById('btnOpenSettings').addEventListener('click', () => {
    modal.classList.add('active');
  });
  document.getElementById('btnCloseSettings').addEventListener('click', () => {
    modal.classList.remove('active');
  });
  document.getElementById('btnSaveSettings').addEventListener('click', () => {
    saveLocalStorageSettings();
    modal.classList.remove('active');
  });
  document.getElementById('btnResetSettings').addEventListener('click', () => {
    resetLocalStorageSettings();
  });
  document.getElementById('btnMigrateIDBv2').addEventListener('click', executeIDBv2Migration);

  // Search & Filter Inputs
  document.getElementById('searchInput').addEventListener('input', (e) => {
    AppState.activeFilter.search = e.target.value.trim();
    applyIncidentFilters();
  });
  document.getElementById('filterCategory').addEventListener('change', (e) => {
    AppState.activeFilter.category = e.target.value;
    applyIncidentFilters();
  });
  document.getElementById('filterPriority').addEventListener('change', (e) => {
    AppState.activeFilter.priority = e.target.value;
    applyIncidentFilters();
  });

  // IDBKeyRange Date Range Button
  document.getElementById('btnDateRangeQuery').addEventListener('click', async () => {
    const start = document.getElementById('filterStartDate').value;
    const end = document.getElementById('filterEndDate').value;

    if (!start || !end) {
      showToast('Please select both start and end dates for IDBKeyRange query.', 'error');
      return;
    }

    try {
      const results = await idbQueryDateRange(start, end);
      AppState.filteredIncidents = results;
      AppState.currentPage = 1;
      renderIncidentTable();
      showToast(`IDBKeyRange query returned ${results.length} records.`, 'success');
    } catch (err) {
      showToast('IDB range query error: ' + err.message, 'error');
    }
  });

  document.getElementById('btnResetFilters').addEventListener('click', () => {
    document.getElementById('searchInput').value = '';
    document.getElementById('filterCategory').value = 'ALL';
    document.getElementById('filterPriority').value = 'ALL';
    document.getElementById('filterStartDate').value = '';
    document.getElementById('filterEndDate').value = '';
    AppState.activeFilter = { search: '', category: 'ALL', priority: 'ALL', startDate: '', endDate: '' };
    AppState.filteredIncidents = [...AppState.incidents];
    AppState.currentPage = 1;
    renderIncidentTable();
  });

  // Pagination Buttons
  document.getElementById('btnPrevPage').addEventListener('click', () => {
    if (AppState.currentPage > 1) {
      AppState.currentPage--;
      renderIncidentTable();
    }
  });
  document.getElementById('btnNextPage').addEventListener('click', () => {
    const totalPages = Math.ceil(AppState.filteredIncidents.length / AppState.pageSize);
    if (AppState.currentPage < totalPages) {
      AppState.currentPage++;
      renderIncidentTable();
    }
  });

  // Responsive Canvas Resize Observer
  const resizeObserver = new ResizeObserver(() => {
    renderCanvasChart();
  });
  resizeObserver.observe(document.getElementById('canvasWrapper'));
}

// Utility Toast Notifications
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// =============================================================================
// 12. BOOTSTRAP APPLICATION
// =============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  console.log('Booting AstraResQ Command Center...');

  loadLocalStorageSettings();
  initServiceWorker();
  initWebWorker();
  initFormHandlers();
  initCanvasHitTesting();
  restoreIncidentDraft();
  loadSessionStats();

  // Initialize parameters with default R = 247
  recalculateParameters(247);
});
