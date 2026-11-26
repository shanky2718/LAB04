# ASTRARESQ – RIGOROUS TEST VALIDATION MATRIX
### Academic Lab 4 Quality Assurance & Evaluation Rubric Checklist

---

## 1. Native HTML5 APIs Verification Matrix

| # | Native HTML5 API | Test Procedure | Expected Result | Status |
| :-: | :--- | :--- | :--- | :-: |
| **1** | **Service Worker** (`service-worker.js`) | Register worker, pre-cache shell assets, simulate network offline via DevTools, reload page. | Application loads completely offline; status pill toggles to `OFFLINE`. | **PASSED** |
| **2** | **Web Worker** (`worker.js`) | Offload P1 analysis payload via `postMessage()`. Observe chunked progress events. | Progress bar updates from 0% to 100%; UI remains at 60 FPS; results returned. | **PASSED** |
| **3** | **IndexedDB** (`astraresq_R`) | Open database, execute CRUD operations, query with `IDBKeyRange`, test v2 migration. | Incidents persist locally; mandatory index active; range queries return correct subsets. | **PASSED** |
| **4** | **Canvas 2D API** (`analyticsCanvas`) | Draw P2 chart using raw 2D context; hover over bars/slices; export PNG. | High-DPI crisp rendering; interactive tooltip displays incident telemetry; PNG downloads. | **PASSED** |
| **5** | **Geolocation API** (`navigator.geolocation`) | Click "Capture GPS"; trigger simulated permission rejection and timeout. | Lat/Lon/Accuracy captured; errors handled gracefully with manual coords fallback. | **PASSED** |
| **6** | **Local Storage** (`astraresq_settings`) | Save preferences JSON; modify canvas theme and warning threshold; reload browser. | Settings persist across reloads; Canvas theme switches dynamically; thresholds update. | **PASSED** |
| **7** | **Session Storage** (`astraresq_form_draft`) | Enter form data without saving; refresh tab (F5); close tab and reopen. | Form draft restores after F5 refresh; clears upon incident submission or tab closure. | **PASSED** |

---

## 2. Dynamic Assignment Parameters Verification (P1 – P6)

| Parameter | Formula | Tested Value ($R=247$) | Validation Method | Evaluation Result |
| :--- | :--- | :--- | :--- | :-: |
| **P1** | $R \pmod 3$ | **1 (Rolling Stats)** | Window size $W = 3 + (247 \pmod 5) = 5$. Verified rolling average, min, and max. | **PASSED** |
| **P2** | $R \pmod 4$ | **3 (Category Donut)** | Rendered multi-segment donut chart with angular mouse hit-testing. | **PASSED** |
| **P3** | $5000 + 100 \times (R \pmod{50})$ | **9,700 Records** | Bulk inserted exactly 9,700 synthetic records into IndexedDB. Insertion time measured. | **PASSED** |
| **P4** | $\text{astraresq\_}R$ | **`astraresq_247`** | Verified database name in DevTools IndexedDB panel. Indexed mandatory index. | **PASSED** |
| **P5** | $\text{astraresq-}R\text{-v1} \to \text{v2}$ | **`astraresq-247-v1/v2`** | Triggered cache migration. Verified deletion of legacy cache key in `activate`. | **PASSED** |
| **P6** | $2 + (R \pmod 4)$ s | **5 seconds** | Verified timer executes `setInterval(saveIncidentDraft, 5000)`. | **PASSED** |

---

## 3. Comprehensive Assignment Tasks Checklist

- [x] **Task 1: PWA & Service Worker**
  - [x] Valid `manifest.json` with icons (192x192, 512x512), `theme_color`, `background_color`.
  - [x] Service Worker `install` event pre-caches application shell assets.
  - [x] Service Worker `activate` event deletes obsolete cache keys.
  - [x] Service Worker `fetch` event provides offline fallback.
  - [x] Live Online/Offline indicator listens to `window.online` and `window.offline`.
  - [x] Service Worker cache v1 to v2 upgrade demonstrated.

- [x] **Task 2: Local Storage Preferences**
  - [x] At least five preferences stored as one JSON object (`astraresq_settings`).
  - [x] Dispatcher Name, Default Category, Priority Threshold, Canvas Theme, Warning Threshold.
  - [x] Settings alter Web Worker analysis, incident registration defaults, and Canvas drawing.
  - [x] Implemented Save Settings and Reset Settings functions.

- [x] **Task 3: Session Storage & Draft Autosave**
  - [x] Autosaves form draft on every input change (`input` event).
  - [x] Autosaves form draft periodically using exact $P_6$ interval ($5\text{s}$).
  - [x] Restores unsaved draft automatically on page refresh.
  - [x] Clears draft upon successful incident submission.
  - [x] Tracks session incidents count in Session Storage.

- [x] **Task 4: Geolocation API with Fallback**
  - [x] `navigator.geolocation.getCurrentPosition` wrapped in an ES6 Promise with `async/await`.
  - [x] Configured with `enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 0`.
  - [x] Displays latitude, longitude, and accuracy in metres.
  - [x] Explicit handling for all 3 error codes: `PERMISSION_DENIED`, `POSITION_UNAVAILABLE`, `TIMEOUT`.
  - [x] Provides manual coordinates input fallback and location-pending fallback.

- [x] **Task 5: Native IndexedDB**
  - [x] Database name: `astraresq_R` (`astraresq_247`).
  - [x] Object store: `incidents` with `keyPath: "id"`.
  - [x] Mandatory index created based on $R$ parity (Category if even, Timestamp if odd).
  - [x] Secondary index created (`priorityIndex`, `responseTimeIndex`).
  - [x] Genuine version 2 migration via `onupgradeneeded` creating `severityIndex` and composite index.
  - [x] CRUD operations: Add, List, Edit, Delete, Search, and Category/Priority filtering.
  - [x] Date-range query using `IDBKeyRange.bound()` on the timestamp index.
  - [x] Generated exactly $P_3$ ($9,700$) synthetic records around Bangalore reference coordinates ($12.9716, 77.5946$).
  - [x] Bulk insert in one `readwrite` transaction with `performance.now()` benchmarking.

- [x] **Task 6: Web Worker Multithreading**
  - [x] Separate `worker.js` script offloading P1 calculation.
  - [x] Implements exact $P_1$ algorithm ($0\implies$ Haversine clustering, $1\implies$ rolling statistics, $2\implies$ z-score anomaly).
  - [x] Emits chunked progress messages updating UI progress bar and percentage indicator.
  - [x] Supports cancellation via `worker.terminate()`.
  - [x] "Run on Main Thread" execution comparison benchmark measuring UI responsiveness.

- [x] **Task 7: Native Canvas 2D Visual Analytics**
  - [x] Pure Canvas 2D implementation without external chart libraries.
  - [x] Implements exact $P_2$ chart ($0\implies$ Bar, $1\implies$ Line, $2\implies$ Scatter Map, $3\implies$ Donut).
  - [x] Chart includes title, labels, legend, analysis data, and highlights $P_1$ findings.
  - [x] High-DPI `devicePixelRatio` scaling ensures crisp rendering.
  - [x] Responsive canvas resizing using `ResizeObserver`.
  - [x] Click and hover mouse hit-testing displaying interactive tooltip with incident details.
  - [x] PNG export functionality via `canvas.toDataURL()`.

- [x] **Section 13: Simulated Ambulance Management**
  - [x] Fleet of 6 simulated ambulance units tracking ID, status, location, assigned incident, and completed trips.
  - [x] Priority queue ordering incidents by simulation rules ($P_1 > P_2 > P_3 > P_4$ + severity).
  - [x] Interactive ambulance dispatch and release cycle.
  - [x] Clear academic simulation disclaimers throughout.

- [x] **Section 14: Smart Response Insight Engine (Innovation)**
  - [x] Autonomous analytical module identifying high-latency response outliers ($> \text{warningThreshold}$).
  - [x] Geographic cluster identification for staging ambulance units.
  - [x] Fleet workload utilization calculation ($U = \frac{\text{Dispatched}}{\text{Total}} \times 100\%$).
  - [x] Synthesizes educational response-efficiency summary recommendations.

- [x] **Section 16: Complete Documentation Suite**
  - [x] `README.md`
  - [x] `DESIGN-NOTE.md`
  - [x] `REFLECTION-TEMPLATE.md`
  - [x] `AI-DECLARATION.md`
  - [x] `VIVA-PREPARATION.md` (35 questions & answers)
  - [x] `TESTING-CHECKLIST.md`
