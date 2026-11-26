# ASTRARESQ – ARCHITECTURAL DESIGN NOTE
### Engineering Specification for HTML5 APIs Integrated System

---

## 1. Client-Side Data Storage Justification Table

Web applications have four distinct native client-side storage mechanisms. AstraResQ utilizes all four, mapping each to its mathematically and architecturally optimal domain:

| Storage Technology | Storage Quota | Persistence Lifespan | Thread Access | Query / Indexing Capabilities | AstraResQ Architectural Role | Justification for Selection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Local Storage** | $\sim 5\text{ MB}$ per origin | Permanent (survives tab closure & browser restarts) | Synchronous on Main Thread only | Key-Value pairs (Strings only, no indexing) | **Task 2: System Preferences** (`astraresq_settings`) | Compact, simple JSON payload storing user preferences (dispatcher name, default category, priority threshold, canvas theme, response warning threshold) that must persist across browser sessions. |
| **Session Storage** | $\sim 5\text{ MB}$ per origin | Ephemeral (survives tab refresh, purged upon tab closure) | Synchronous on Main Thread only | Key-Value pairs (Strings only, no indexing) | **Task 3: Incident Form Drafts & Tab Stats** (`astraresq_form_draft`) | Prevents data loss during accidental page reloads while guaranteeing that draft states are isolated to a single tab and automatically purged when the user concludes their work session. |
| **IndexedDB** | $> 500\text{ MB}$ (up to 60-80% of free disk space) | Permanent (survives until explicitly purged or disk quota eviction) | Asynchronous via Events & Promises; accessible in Workers | Full Object Store, B-Tree indexes, Cursor iteration, `IDBKeyRange` queries | **Task 5: High-Volume Incidents** (`astraresq_R`) | Capable of holding $P_3$ ($5000\text{--}10000+$) incident records with high-speed indexing (`category`, `timestamp`, `priority`) and bulk transactional inserts without UI thread lockup. |
| **Cache API (Service Worker)** | Varies with browser disk quota ($> 1\text{ GB}$) | Permanent (governed by Service Worker lifecycle) | Asynchronous via Promises in Service Worker & Window | Request/Response matching (`match`, `put`, `delete`) | **Task 1: Offline App Shell & Static Assets** (`astraresq-R-v1`) | Enables deterministic offline capability by caching HTML, CSS, JavaScript, Web Workers, icons, and manifests, bypassing network latency and outages. |

---

## 2. Integrated HTML5 API Data-Flow Diagram

```mermaid
flowchart TD
    subgraph Client_Sensors ["1. Sensor Layer"]
        GPS["HTML5 Geolocation API<br/>navigator.geolocation.getCurrentPosition()"]
    end

    subgraph Form_Intake ["2. Incident Intake & Ephemeral State"]
        Form["Incident Registration Form"]
        S_Draft["Session Storage<br/>(Every keystroke + P6 Periodic Timer)"]
        Form -->|Autosaves Draft| S_Draft
        S_Draft -.->|Restores on Refresh| Form
    end

    subgraph Client_Persistence ["3. High-Capacity Transactional Database"]
        IDB[("IndexedDB: astraresq_R<br/>Object Store: incidents")]
        IDB_Migrate["v1 to v2 Migration<br/>(onupgradeneeded: severityIndex)"]
        IDB --- IDB_Migrate
    end

    subgraph Multithreaded_Compute ["4. Background Computation Engine"]
        Worker["Web Worker (worker.js)<br/>P1 Analysis Engine"]
        Prog["Progress Stream<br/>(postMessage percent: 0..100)"]
    end

    subgraph Visual_Analytics ["5. Visual Telemetry & Insights"]
        Canvas["Native Canvas 2D Engine<br/>(P2 Chart & Hit-Testing Tooltip)"]
        Insight["Smart Response Insight Engine<br/>(Latency & Cluster Analysis)"]
        PNG["PNG Telemetry Export<br/>canvas.toDataURL()"]
    end

    subgraph Configuration_And_Resilience ["6. Governance & Resilience"]
        LS["Local Storage<br/>(astraresq_settings JSON)"]
        SW["Service Worker<br/>(astraresq-R-v1/v2 Cache)"]
    end

    GPS -->|Lat, Lon, Accuracy| Form
    Form -->|Add Incident| IDB
    IDB -->|Payload Records| Worker
    Worker -->|Chunked Progress| Prog
    Prog -->|Update UI Bar| Form
    Worker -->|Analysis Findings| Canvas
    Worker -->|Analysis Findings| Insight
    Canvas -->|Render Snapshot| PNG
    LS -.->|Themes & Thresholds| Canvas
    LS -.->|Warning Limits| Worker
    SW -.->|Offline App Shell| Client_Sensors
```

---

## 3. Web Worker Architecture & Multithreaded Processing

### Why Offload to a Web Worker?
In emergency operations, processing $P_3$ ($9,700$ records) using algorithms like pairwise proximity clustering ($O(N^2)$ or $O(N \log N)$) or calculating variance across thousands of floating-point numbers consumes significant CPU time. Executing this on the main thread causes:
1. Complete frame-rate collapse ($0\text{ FPS}$).
2. Freezing of user input controls, buttons, and animations.
3. Potential browser "Page Unresponsive" dialog warnings.

### Worker Execution Architecture:
* **Thread Boundary:** `worker.js` runs in an isolated `DedicatedWorkerGlobalScope`, with zero access to the DOM, `window`, or UI elements.
* **Communication Protocol:** JSON message passing via `postMessage()`:
  * **Input:** `{ action: 'ANALYZE', incidents, R, P1, warningThreshold }`
  * **Progress Stream:** `{ type: 'PROGRESS', percent, statusText, processedCount, totalCount }` emitted every 250 records to provide a smooth, responsive progress bar.
  * **Output:** `{ type: 'COMPLETE', results, metrics: { executionTimeMs, recordCount, algorithmName } }`
* **Cancelation Safety:** Invoking `worker.terminate()` immediately terminates the background OS thread.
* **Main Thread Benchmark:** AstraResQ provides a "Run on Main Thread" comparison mode, proving that the Web Worker preserves UI responsiveness while executing computationally intensive tasks.

---

## 4. Geolocation Configuration & Error Handling Strategy

The HTML5 Geolocation API interface is wrapped inside an ES6 Promise:
```javascript
function captureGeolocationPromise(options = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocation unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}
```

### Configuration Options:
* `enableHighAccuracy: true` — Requests hardware GPS/GLONASS triangulation rather than coarse IP geolocation.
* `timeout: 10000` — Prevents infinite pending states by rejecting after 10 seconds.
* `maximumAge: 0` — Forces acquisition of fresh positioning telemetry.

### Error Handling Protocol:
1. **Error Code 1 (`PERMISSION_DENIED`):** User rejected browser location prompt. Fallback: Automatically displays manual coordinate inputs (`manualLat`, `manualLon`).
2. **Error Code 2 (`POSITION_UNAVAILABLE`):** Satellites or cellular triangulation unavailable. Fallback: Activates manual entry.
3. **Error Code 3 (`TIMEOUT`):** Signal lock took longer than 10 seconds. Fallback: Offers a one-click **"Location-Pending"** fallback button, allowing dispatchers to register incidents without blocking triage.

---

## 5. IndexedDB Version 2 Schema Migration Architecture

IndexedDB enforces atomic schema modifications within the `onupgradeneeded` lifecycle hook:

```javascript
request.onupgradeneeded = (event) => {
  const db = event.target.result;
  const oldVersion = event.oldVersion;

  let store;
  if (!db.objectStoreNames.contains('incidents')) {
    store = db.createObjectStore('incidents', { keyPath: 'id' });
  } else {
    store = event.target.transaction.objectStore('incidents');
  }

  // Mandatory Index based on R parity:
  if (R % 2 === 0) {
    if (!store.indexNames.contains('categoryIndex')) {
      store.createIndex('categoryIndex', 'category', { unique: false });
    }
  } else {
    if (!store.indexNames.contains('timestampIndex')) {
      store.createIndex('timestampIndex', 'timestamp', { unique: false });
    }
  }

  // Version 2 Genuine Migration:
  if (event.newVersion >= 2) {
    if (!store.indexNames.contains('severityIndex')) {
      store.createIndex('severityIndex', 'severity', { unique: false });
    }
    if (!store.indexNames.contains('priority_category')) {
      store.createIndex('priority_category', ['priority', 'category'], { unique: false });
    }
  }
};
```

This ensures zero data loss during schema evolution while adding indices for queries.

---

## 6. Innovation: Smart Response Insight Engine

The **Smart Response Insight Engine** is a client-side analytical module that processes Web Worker outputs:

1. **Mathematical Latency Outlier Detection:** Filters incidents where simulated response time exceeds `settings.warningThreshold`.
2. **Spatial Proximity Cluster Synthesis:** When $P_1 = 0$ (Haversine clustering), it aggregates identified clusters and generates corridor pre-positioning recommendations.
3. **Fleet Workload Utilization Scoring:** Computes:
   $$\text{Utilization} = \frac{\text{Active Dispatched Ambulances}}{\text{Total Fleet Size}} \times 100\%$$
   If utilization $\ge 65\%$, it triggers proactive resource warnings.
4. **Educational Efficiency Reporting:** Generates human-readable command recommendations explaining triage bottlenecks and simulation findings.
