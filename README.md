# ASTRARESQ – SMART AMBULANCE PRIORITY SIMULATOR
### *Every Second Matters. Every Response Counts.*

![AstraResQ System](https://img.shields.io/badge/System-AstraResQ%20v2.0-ef4444?style=for-the-badge)
![Architecture](https://img.shields.io/badge/Architecture-Pure%20Vanilla%20HTML5%20APIs-00e5ff?style=for-the-badge)
![PWA](https://img.shields.io/badge/PWA-Offline%20Capable%20ServiceWorker-10b981?style=for-the-badge)
![Academic](https://img.shields.io/badge/Course-Full%20Stack%20Development%20Lab%204-8b5cf6?style=for-the-badge)

> **IMPORTANT ACADEMIC SIMULATION DISCLAIMER:**  
> **AstraResQ is an educational software engineering simulation**, not a real-world emergency dispatch or clinical triage system. All priority scoring formulas, response-time calculations, and ambulance movements are configurable academic simulation rules. Never present or interpret simulated recommendations as clinical decisions or real ambulance dispatch instructions.

---

## 1. Project Overview & Problem Statement

In metropolitan emergency medical services (EMS), seconds make the difference between patient survival and morbidity. Dispatch operators face severe operational challenges:
1. **Algorithmic Priority Allocation:** Managing triage categories under time constraints.
2. **Transit & Golden-Hour Latency:** Tracking simulated response times across congested transit corridors.
3. **Hotspot & Anomaly Identification:** Detecting spatial emergency clusters and severe response outliers before systemic paralysis occurs.
4. **Network Resilience & Offline Continuity:** Dispatch workstations must operate continuously even during catastrophic network outages.

**AstraResQ** resolves these challenges through an educational, zero-dependency, pure Vanilla HTML5 command dashboard. It integrates all **seven native HTML5 APIs** into a unified, client-side progressive web application that delivers high-performance analytics, interactive Canvas 2D telemetry, background Web Worker computation, and offline IndexedDB persistence.

---

## 2. Technology Restrictions & Compliance

To satisfy the academic rubric requirements, **AstraResQ strictly enforces 100% native web platform APIs**:
- **Markup:** Semantic HTML5 (ARIA landmark roles, accessible controls).
- **Styling:** Responsive CSS3 (CSS Grid, Flexbox, CSS Custom Properties, hardware-accelerated animations).
- **Scripting:** Pure Vanilla JavaScript (ES6+ async/await, Promises, typed structures).
- **Native APIs Utilized:**
  1. **Service Workers (Cache API)** – App shell caching, offline operations, cache v1 $\to$ v2 migration.
  2. **Web Workers** – Multithreaded background algorithmic analysis (P1) without UI thread blocking.
  3. **IndexedDB** – High-capacity transactional client-side database (`astraresq_R`) with custom Promise wrappers and v2 migration.
  4. **Canvas 2D API** – Custom high-DPI visual analytics charts (P2) with mouse hit-testing and PNG export.
  5. **Geolocation API** – GPS coordinate intake with fallback handling and accuracy telemetry.
  6. **Local Storage** – Persistent system preferences saved as a unified JSON object.
  7. **Session Storage** – Automatic draft saving on every keystroke and periodic timer (P6).

*Strictly zero external frameworks or dependencies are loaded (No React, Angular, Vue, Chart.js, D3, Dexie, idb, or Workbox).*

---

## 3. Register Number ($R$) Dynamic Parameter Formulations

The system dynamically adapts all assignment rules based on the user's university register number $R$ (last 3 digits):

$$\text{Active Preset: } R = 247$$

| Parameter | Mathematical Formula | Calculated Value ($R=247$) | Assignment Rule & Implementation |
| :--- | :--- | :--- | :--- |
| **P1** | $R \pmod 3$ | **1** | **Rolling Response-Time Statistics:** Rolling average, minimum, and maximum simulated response times calculated over window $W = 3 + (R \pmod 5) = 5$ entries. |
| **P2** | $R \pmod 4$ | **3** | **Category Donut Chart:** Native Canvas 2D donut chart showing category distribution with angular hit-testing. |
| **P3** | $5000 + 100 \times (R \pmod{50})$ | **9,700** | **Synthetic Dataset Size:** Exact number of synthetic records generated around Bangalore reference coordinates. |
| **P4** | $\text{astraresq\_}R$ | **`astraresq_247`** | **IndexedDB Database Name:** Object store `incidents` with mandatory index (`timestampIndex` since $R$ is odd). |
| **P5** | $\text{astraresq-}R\text{-v1} \to \text{v2}$ | **`astraresq-247-v1` $\to$ `v2`** | **Service Worker Cache Keys:** Pre-caches app shell; supports genuine v1 to v2 migration and purge. |
| **P6** | $2 + (R \pmod 4)$ seconds | **5 seconds** | **SessionStorage Autosave Interval:** Periodic draft debouncing timer scheduled via `setInterval`. |

### Full Parameter Algorithm Table:
* **$P_1$ (Web Worker Analysis):**
  * $0 \implies$ Geographical proximity clustering using Haversine distance, $D = 50 + R\text{ m}$.
  * $1 \implies$ Rolling average, min, and max of response time with window $W = 3 + (R \pmod 5)$.
  * $2 \implies$ Response-time anomaly detection using z-score and $T = 1.5 + 0.25 \times (R \pmod 5)$.
* **$P_2$ (Canvas 2D Visualization):**
  * $0 \implies$ Bar chart by incident category.
  * $1 \implies$ Line chart over time.
  * $2 \implies$ Geographical scatter map coloured by $P_1$ results.
  * $3 \implies$ Donut chart by category.

*(Note: AstraResQ includes a live interactive Register Number switcher in the UI header allowing evaluation of ANY 3-digit $R$ value instantly!)*

---

## 4. System Architecture & Integrated Data Flow

The seven HTML5 APIs are tightly coupled in an end-to-end event-driven pipeline:

```
[HTML5 Geolocation API]
       │
       ▼ (GPS Lat/Lon/Accuracy captured or manual fallback)
[Incident Registration Form]
       │
       ├─► [Session Storage] (Draft saved on every keystroke + every P6 seconds)
       │
       ▼ (Submit Incident)
[IndexedDB: astraresq_R] (Transactional persistence & IDBKeyRange queries)
       │
       ▼ (postMessage payload)
[Web Worker: worker.js] (Background execution of P1 algorithm: 0, 1, or 2)
       │
       ├─► [Worker Progress Events] (Animated UI progress bar & percentage)
       ▼ (Complete results)
[Native Canvas 2D Engine] (Renders P2 chart with DPI scaling & hover hit-testing)
       ▲
       │
[Local Storage] (Preferences alter worker warning thresholds & Canvas theme)
       ▲
[Service Worker] (App shell cached for complete offline resilience)
```

---

## 5. Database Schema & Migration Specification

### Database Details:
* **Name:** `astraresq_R` (e.g., `astraresq_247`)
* **Primary Object Store:** `incidents`
* **Key Path:** `id` (String: e.g., `INC-247-123456` or `SYNTH-247-00001`)

### Indexes:
1. **Mandatory Index:**
   * If $R$ is even $\implies$ `categoryIndex` on property `category`.
   * If $R$ is odd $\implies$ `timestampIndex` on property `timestamp`.
2. **Secondary Useful Indexes:**
   * `priorityIndex` on property `priority`.
   * `responseTimeIndex` on property `simulatedResponseTime`.
3. **Genuine Version 2 Migration (`onupgradeneeded`):**
   * Checks `event.newVersion >= 2`
   * Adds `severityIndex` on property `severity`.
   * Adds composite index `priority_category` on `['priority', 'category']`.

### Incident Record Entity Schema:
```javascript
{
  id: "INC-247-817294",                     // Unique string ID
  timestamp: "2026-11-26T14:30:00.000Z",    // ISO 8601 string
  category: "Cardiac emergency",             // Emergency category
  severity: 8,                              // Integer 1 to 10
  priority: "P1 - Critical",                // Configurable simulation priority
  simulatedResponseTime: 7.5,               // Numeric (minutes)
  latitude: 12.9716,                        // Floating-point degrees
  longitude: 77.5946,                       // Floating-point degrees
  accuracy: 15,                             // Metres
  locationStatus: "captured",               // "captured" | "manual" | "pending"
  description: "Patient experiencing...",   // Free-text observations
  isSynthetic: false,                       // Boolean flag
  ambulanceId: "AMB-101",                   // Assigned vehicle ID or null
  incidentStatus: "Dispatched"              // "Queued" | "Dispatched" | "Resolved (Sim)"
}
```

---

## 6. Installation & Localhost Execution Instructions

Because AstraResQ utilizes Service Workers and Web Workers, it must be served over `http://localhost` (or HTTPS) due to browser security origins.

### Option 1: Native Python HTTP Server (Recommended)
1. Open PowerShell / Terminal in the project root:
   ```powershell
   cd C:\Users\Admin\.gemini\antigravity\scratch\astraresq
   ```
2. Start the local HTTP server:
   ```powershell
   python -m http.server 8000
   ```
3. Open your browser and navigate to:
   ```
   http://localhost:8000
   ```

### Option 2: Live Server or Any Static Host
* Visual Studio Code Live Server extension: Right click `index.html` $\to$ **Open with Live Server**.

---

## 7. Complete Feature Walkthrough

### 1. Simulated Ambulance Fleet Management (Section 13)
* Tracks 6 simulated ambulance units (`AMB-101` to `AMB-106`) across Bangalore base locations.
* Tracks status: `Available`, `Dispatched`, `On Scene`, `Returning`.
* Real-time dispatching from the **Priority Simulation Queue**, sorting cases by priority weight ($P_1 > P_2 > P_3 > P_4$) and severity.
* Releasing units updates incident status to `Resolved (Sim)` and increments completed trips.

### 2. Smart Response Insight Engine (Section 14 Innovation)
* Autonomous analytical layer evaluating worker output:
  * Detects incidents exceeding the `warningThreshold` set in LocalStorage.
  * Identifies geographic emergency clusters and recommends staging units.
  * Calculates fleet workload utilization percentage.
  * Produces an educational response-efficiency summary report.

### 3. Native Canvas 2D Analytics (Task 7 & P2)
* Implements crisp `devicePixelRatio` scaling.
* Supports responsive resizing via `ResizeObserver`.
* Click/hover hit-testing with interactive floating tooltip displaying incident telemetry.
* One-click **Export PNG** feature generating high-resolution telemetry snapshots.

### 4. High-Volume Synthetic Data Generator (Task 5 & P3)
* Bulk generates exactly $P_3 = 5000 + 100 \times (R \pmod{50})$ synthetic incidents.
* Uses a single atomic read-write IndexedDB transaction.
* Benchmarks insertion throughput using high-resolution `performance.now()`.

### 5. Multithreaded Web Worker & Benchmark Comparison (Task 6)
* Offloads algorithmic heavy lifting to `worker.js`.
* Granular progress reporting updating animated UI progress bars.
* Cancel execution at any time via `worker.terminate()`.
* "Run on Main Thread" execution benchmark showing the exact UI-blocking penalty avoided by the Web Worker.

---

## 8. Offline Resilience Workflow

1. On initial visit, the Service Worker pre-caches the complete application shell:
   * `index.html`, `style.css`, `app.js`, `worker.js`, `manifest.json`, and icons.
2. If the user disconnects their internet connection (or airplane mode is engaged):
   * The UI beacon switches to **OFFLINE** mode via the `window.addEventListener('offline')` listener.
   * All navigation and asset fetches are fulfilled from the active Cache API (`astraresq-247-v1`).
   * New incidents can be recorded using manual coordinates or location-pending fallbacks.
   * All data continues to persist locally in IndexedDB.
   * Background Web Worker analysis and Canvas rendering continue to operate flawlessly.
3. When network connectivity is restored, the `online` event fires, seamlessly resuming normal operation.
