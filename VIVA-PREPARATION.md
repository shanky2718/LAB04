# ASTRARESQ – COMPREHENSIVE VIVA VOCE DEFENCE GUIDE
### 35 In-Depth Technical Questions & Exemplar Answers for Academic Evaluation

---

### Part 1: Service Worker & PWA Architecture (Task 1 & P5)

#### Q1: What is a Service Worker, and how does its lifecycle differ from normal JavaScript scripts?
**Answer:** A Service Worker is an event-driven, programmable network proxy running in a background thread independent of web pages. Unlike standard scripts that terminate when the browser tab closes, a Service Worker survives tab destruction. Its lifecycle consists of:
1. `Registration`: Browser registers the script.
2. `Installation` (`install` event): Pre-caches static application assets.
3. `Activation` (`activate` event): Purges old cache versions and takes control of existing clients via `clients.claim()`.
4. `Fetch` (`fetch` event): Intercepts outbound HTTP requests to serve cached responses or make network requests.

#### Q2: How does AstraResQ implement the v1 to v2 Service Worker cache migration (P5)?
**Answer:** In `service-worker.js`, cache version keys are defined dynamically as `astraresq-${R}-v1`. During the `activate` event, the worker calls `caches.keys()`, iterates over all existing cache stores, and invokes `caches.delete(cacheName)` for any store starting with `astraresq-` that does not match the active cache version. This guarantees obsolete assets are deleted, freeing client storage.

#### Q3: Why does `cache.addAll()` fail if a single asset fails to load?
**Answer:** `cache.addAll()` is an atomic operation. It accepts an array of URLs, fetches them, and puts them into the cache. If any single request returns a 4xx/5xx status code or network failure, the returned Promise rejects, the entire installation phase fails, and the Service Worker is marked as redundant.

#### Q4: Why must Service Workers only run on HTTPS or localhost?
**Answer:** Because Service Workers possess the ability to intercept all network traffic, rewrite requests, and synthesize HTTP responses (Man-in-the-Middle capability), the W3C security model mandates transport layer security (HTTPS) to prevent malicious injection, with an exception carved out for `localhost` for local development.

---

### Part 2: Local Storage & Session Storage (Tasks 2 & 3, P6)

#### Q5: What is the fundamental difference between Local Storage and Session Storage?
**Answer:** Both are synchronous, origin-bound, key-value web storage APIs holding string data up to $\sim 5\text{ MB}$. However:
- **Local Storage** persists permanently across browser restarts until explicitly cleared via `localStorage.clear()` or user intervention.
- **Session Storage** persists only for the duration of the page session. It survives page refreshes within the same tab, but is completely destroyed when the tab or window is closed.

#### Q6: Why does Session Storage survive a page reload (F5) but clear when the tab closes?
**Answer:** Browsers maintain session storage contexts tied to the internal "top-level browsing context" ID. A page refresh or navigation within the same tab reuses the existing browsing context, keeping session storage intact. Closing the tab terminates the browsing context, releasing its associated ephemeral memory store.

#### Q7: Why did AstraResQ store five preferences as a single JSON object in Local Storage?
**Answer:** Storing preferences as `{ dispatcherName, defaultCategory, priorityThreshold, canvasTheme, warningThreshold }` in one JSON object ensures an atomic read and write operation (`localStorage.setItem('astraresq_settings', JSON.stringify(obj))`), preventing partial preference corruption and reducing DOM storage I/O overhead.

#### Q8: How does the parameter P6 autosave mechanism function?
**Answer:** $P_6 = 2 + (R \pmod 4)$ seconds. AstraResQ binds both an `input` event listener (saving drafts instantly upon keystrokes) and a periodic `setInterval` running every $P_6 \times 1000\text{ ms}$. This dual strategy prevents loss of unsaved incident notes due to sudden browser crashes or tab reloads.

---

### Part 3: Geolocation API (Task 4)

#### Q9: What are the three configuration parameters of `getCurrentPosition()`?
**Answer:**
1. `enableHighAccuracy: true` — Requests the device's GPS hardware or cellular triangulation for maximum precision.
2. `timeout: 10000` — Sets the maximum time (10 seconds) the browser may take before rejecting with a timeout error.
3. `maximumAge: 0` — Disallows the use of previously cached position readings, forcing the hardware to acquire fresh coordinates.

#### Q10: What are the three specific error codes returned by the Geolocation API?
**Answer:**
- `error.PERMISSION_DENIED (Code 1)`: The user refused the location permission prompt.
- `error.POSITION_UNAVAILABLE (Code 2)`: The network or satellites cannot calculate the position.
- `error.TIMEOUT (Code 3)`: The device could not acquire a position within the configured timeout duration.

#### Q11: How does AstraResQ ensure dispatchers can record emergencies if Geolocation fails or is offline?
**Answer:** AstraResQ provides a **Manual Coordinate Override** toggle where dispatchers can input latitude and longitude coordinates manually, as well as a **Location-Pending Fallback** button that tags the incident as `locationStatus: 'pending'` without halting triage.

---

### Part 4: Native IndexedDB & Data Migration (Task 5, P3 & P4)

#### Q12: Why is IndexedDB preferred over Local Storage for storing incident records?
**Answer:** Local Storage is synchronous, blocking the main UI thread during read/write cycles, and is strictly capped at $\sim 5\text{ MB}$ of string data. IndexedDB is an asynchronous, transactional, object-oriented database supporting hundreds of megabytes of structured data, secondary B-tree indexes, range queries (`IDBKeyRange`), and cursor iteration without causing UI stutter.

#### Q13: What triggers the `onupgradeneeded` event in IndexedDB?
**Answer:** `onupgradeneeded` is fired only when opening a database with an integer version higher than the current installed version, or when the database is created for the first time. It is the only place in the IndexedDB API where schema changes (creating/deleting object stores and indexes) are permitted.

#### Q14: Explain the difference between an Object Store and an Index in IndexedDB.
**Answer:** An **Object Store** is the primary container storing structured JavaScript objects (analogous to a SQL table or MongoDB collection) accessed by a primary key (`keyPath: 'id'`). An **Index** is an auxiliary B-Tree data structure built on a specific property within the stored objects that enables high-speed lookups and range queries without full collection scanning.

#### Q15: How does AstraResQ implement the mandatory index based on R parity?
**Answer:** If $R$ is even, the system executes `store.createIndex('categoryIndex', 'category', { unique: false })`. If $R$ is odd, the system creates `store.createIndex('timestampIndex', 'timestamp', { unique: false })`.

#### Q16: How does AstraResQ execute date-range queries using `IDBKeyRange`?
**Answer:** It creates a bounded range using `IDBKeyRange.bound(startDate, endDate)`. It then accesses the `timestampIndex` and calls `index.openCursor(keyRange)`, retrieving only the records within that range without scanning the entire database.

#### Q17: How does AstraResQ insert $P_3$ ($9,700$) records within a single transaction?
**Answer:** It opens a single `readwrite` transaction (`db.transaction(['incidents'], 'readwrite')`), iterates synchronously across the pre-allocated array of synthetic incident objects calling `store.put(record)`, and awaits `tx.oncomplete`. This achieves maximum insertion throughput (thousands of records per second).

---

### Part 5: Multithreaded Web Workers (Task 6 & P1)

#### Q18: What is a Web Worker, and why is it essential for P1 analysis?
**Answer:** A Web Worker executes JavaScript code in a separate OS-level thread parallel to the main UI thread. It communicates via message passing (`postMessage` and `onmessage`). Offloading $P_1$ calculations (e.g., $O(N^2)$ proximity clustering or statistical variance across 9,700 items) to `worker.js` guarantees that the UI thread remains at a smooth 60 FPS without freezing or input latency.

#### Q19: What browser APIs are accessible and prohibited inside a Web Worker?
**Answer:**
- **Prohibited:** DOM elements, `window`, `document`, `parent`, LocalStorage, SessionStorage.
- **Accessible:** `IndexedDB`, `fetch()`, `importScripts()`, `navigator`, `crypto`, `performance.now()`, `setTimeout()`, `setInterval()`.

#### Q20: How does AstraResQ report incremental progress from the Web Worker?
**Answer:** As the worker iterates through incidents, every 250 records it calls `self.postMessage({ type: 'PROGRESS', percent, statusText })`. The main thread listener receives these messages and updates the CSS width of `#workerProgressBar` and the percentage text.

#### Q21: What is the purpose of `worker.terminate()`?
**Answer:** `worker.terminate()` immediately terminates the background worker thread from the main thread, clearing pending tasks and stopping any long-running loops.

#### Q22: What does the "Run on Main Thread" comparison demonstrate?
**Answer:** It runs the identical mathematical analysis algorithm directly on the main thread and measures execution time with `performance.now()`. It demonstrates that while the CPU time is similar, executing on the main thread causes frame drops and UI freezing, whereas the Web Worker leaves the dashboard responsive.

---

### Part 6: Native Canvas 2D Visual Analytics (Task 7 & P2)

#### Q23: Why does Canvas appear blurry on high-resolution displays, and how did you resolve it?
**Answer:** Standard displays have a `window.devicePixelRatio` of 1, while Retina/4K displays have a ratio of 2 or 3. If an HTML canvas is sized only in CSS pixels, the browser upscales the low-resolution bitmap, causing blurriness. AstraResQ resolves this by scaling the internal canvas bitmap dimensions by DPR:
```javascript
const dpr = window.devicePixelRatio || 1;
canvas.width = rect.width * dpr;
canvas.height = rect.height * dpr;
ctx.scale(dpr, dpr);
```

#### Q24: How is mouse hit-testing implemented in pure Canvas 2D without Chart.js?
**Answer:**
1. During the render pass, the coordinates and dimensions of each visual element (bars, line points, donut slices) are pushed to an array `AppState.canvasHitRegions`.
2. On `mousemove`, the cursor's relative canvas position is calculated: `mouseX = e.clientX - rect.left`.
3. For rectangular elements (bars): checked via bounding box formula ($x \le mouseX \le x+w$).
4. For donut slices: checked via polar coordinates: distance $r = \sqrt{\Delta x^2 + \Delta y^2}$ and angle $\theta = \text{atan2}(\Delta y, \Delta x)$ against start and end slice angles.
5. If matched, the floating DOM tooltip is populated and positioned at the cursor.

#### Q25: How does the PNG Export feature work?
**Answer:** It invokes `canvas.toDataURL('image/png')`, generating a base64 Data URL string representing the PNG encoding of the canvas bitmap. It assigns this to an anchor element with `download="AstraResQ-Analytics.png"` and programmatically calls `.click()`.

---

### Part 7: Algorithms, Ambulance Fleet & Smart Response Engine

#### Q26: Explain the Haversine formula used when P1 = 0.
**Answer:** The Haversine formula calculates the great-circle distance between two points on a sphere given their latitudes and longitudes:
$$a = \sin^2\left(\frac{\Delta \phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta \lambda}{2}\right)$$
$$c = 2 \cdot \text{atan2}\left(\sqrt{a}, \sqrt{1-a}\right)$$
$$d = R \cdot c \quad (R = 6,371,000\text{ m})$$
If $d \le D$ ($50 + R\text{ metres}$), the two incidents are clustered together.

#### Q27: Explain the Rolling Statistics algorithm when P1 = 1.
**Answer:** Incidents are sorted chronologically. For each incident $i$, a sliding window of size $W = 3 + (R \pmod 5)$ entries $[i - W + 1, i]$ is evaluated. The algorithm calculates the rolling average, minimum, and maximum simulated response times to identify short-term latency trends.

#### Q28: Explain the Z-Score Anomaly Detection algorithm when P1 = 2.
**Answer:** It computes the population mean $\mu$ and standard deviation $\sigma$ across all response times. For each incident, it evaluates:
$$z = \frac{x_i - \mu}{\sigma}$$
If $|z| > T$ (where $T = 1.5 + 0.25 \times (R \pmod 5)$), the incident is flagged as a statistical outlier.

#### Q29: What priority sorting rules govern the Priority Simulation Queue?
**Answer:** The queue sorts incidents primarily by priority weight:
`P1 - Critical (4)` $>$ `P2 - High (3)` $>$ `P3 - Medium (2)` $>$ `P4 - Low (1)`.
Ties are resolved by clinical severity score (1–10 descending), ensuring immediate dispatch for life-threatening cases.

#### Q30: What is the Smart Response Insight Engine (Section 14 Innovation)?
**Answer:** An autonomous intelligence layer that correlates worker analysis with ambulance fleet capacity. It identifies cases exceeding `warningThreshold`, calculates fleet workload utilization ($U = \frac{\text{Dispatched}}{\text{Total}} \times 100\%$), identifies geographic clusters, and synthesizes operational recommendations for staging ambulances.

#### Q31: How do Local Storage settings dynamically alter Canvas rendering and Worker analysis?
**Answer:** Updating the Canvas theme in settings updates `data-theme` on the body and redraws the canvas using corresponding palette colors. Updating `warningThreshold` changes the outlier threshold evaluated by both the Web Worker and the Smart Response Engine.

#### Q32: What happens if the user registers an incident while offline?
**Answer:** The Service Worker serves the application shell from cache. The Geolocation fallback allows manual coordinate entry. The incident is committed transactionally to local IndexedDB. The UI updates immediately.

#### Q33: Why is AstraResQ identified as an educational simulation rather than a clinical triage tool?
**Answer:** Medical triage (e.g., START, Manchester Triage) requires certified clinical diagnostic protocols and real-world telematics. AstraResQ is an academic engineering demonstration modeling priority queues, transit heuristics, and HTML5 APIs.

#### Q34: What is the structured clone algorithm in Web Worker communication?
**Answer:** `postMessage()` transfers data using the structured clone algorithm. It duplicates complex object graphs including circular references, Arrays, Sets, Maps, and TypedArrays, ensuring memory isolation between threads.

#### Q35: How does AstraResQ ensure zero external framework dependencies?
**Answer:** All DOM manipulation uses standard DOM APIs (`document.getElementById`, `createElement`), styling uses vanilla CSS Custom Properties, persistence uses native IndexedDB/LocalStorage/SessionStorage, and graphics use raw Canvas 2D context drawing commands.
