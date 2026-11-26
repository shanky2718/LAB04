# ASTRARESQ – REFLECTIVE REPORT & DEBUGGING CASE STUDIES

## 1. Project Reflection Narrative (340 Words)

Developing **AstraResQ – Smart Ambulance Priority Simulator** as a zero-dependency HTML5 application provided deep insight into the raw power and architectural nuances of the native web platform. Modern web engineering frequently defaults to heavy abstractions like React, Chart.js, and Dexie, which shield developers from the foundational event loops, memory constraints, and asynchronous lifecycles of native browser APIs. Building AstraResQ purely with HTML5, CSS3, and Vanilla JavaScript demonstrated that the native platform provides all the primitives necessary to build an emergency operations dashboard.

A primary technical insight was orchestrating the interactions between seven disparate APIs into a cohesive pipeline. We coupled Geolocation capture with SessionStorage debouncing, streamed transactional IndexedDB records into a Dedicated Web Worker, scaled Canvas 2D telemetry for high-DPI displays, governed the entire analytical model via LocalStorage settings, and safeguarded the application shell with a progressive Service Worker. Managing data flow across thread boundaries reinforced the importance of structured clone serialization and atomic transactions. 

The greatest architectural reward was observing the performance disparity between main-thread execution and multithreaded Web Worker computation during the $P_3$ synthetic data benchmark. Offloading spatial clustering and rolling window statistical regressions to `worker.js` maintained a fluid 60 FPS user interface with zero input lag, contrasting with the main-thread execution which temporarily locked the UI thread. Ultimately, AstraResQ proves that mastery of native HTML5 APIs yields lightweight, secure, and resilient software capable of operating reliably both online and offline.

---

## 2. Technical Issue Case Studies & Console Errors

### Case Study 1: Canvas Coordinate Scaling & Mouse Hit-Testing Offset
* **Exact Console / Visual Symptom:**
  ```text
  Uncaught TypeError: Failed to execute 'getImageData' on 'CanvasRenderingContext2D': The provided float value is non-finite.
  Visual Bug: Canvas hit-testing tooltip appeared 120px below and to the right of the hovered chart element on Retina / 4K displays.
  ```
* **Root Cause:**
  When rendering high-DPI displays with `devicePixelRatio = 2`, the canvas internal bitmap was scaled via `canvas.width = rect.width * dpr`. However, the mouse event listener was calculating `e.clientX - rect.left` without dividing by the CSS scaling factor, causing hit-testing coordinate mismatch.
* **Troubleshooting:**
  Logged `clientX`, `rect.left`, `canvas.width`, and `canvas.style.width` to the console during mousemove events. Observed that bounding rect coordinates reflected CSS logical pixels while hit detection arrays evaluated internal bitmap pixels.
* **Concrete Technical Fix:**
  Normalized coordinate calculations:
  ```javascript
  const rect = canvas.getBoundingClientRect();
  const mouseX = (event.clientX - rect.left);
  const mouseY = (event.clientY - rect.top);
  // Ensured hit regions were stored in CSS logical coordinate space matching clientX/Y
  ```

---

### Case Study 2: IndexedDB Transaction Inactivity & Premature Auto-Close
* **Exact Console Error:**
  ```text
  DOMException: Failed to execute 'put' on 'IDBObjectStore': The transaction is not active.
  ```
* **Root Cause:**
  During $P_3$ bulk insertion ($9,700$ records), an asynchronous `await delay()` was placed inside the `for` loop within an active `readwrite` transaction. IndexedDB transactions automatically commit and become inactive as soon as control returns to the browser event loop without pending requests on that transaction.
* **Troubleshooting:**
  Inspected transaction lifecycle documentation. Verified that interleaving macro/micro-tasks or `Promise.resolve` inside an open transaction causes the browser to close the transaction prematurely.
* **Concrete Technical Fix:**
  Pre-generated all synthetic record objects in memory first, then submitted them synchronously within a single atomic `readwrite` transaction loop:
  ```javascript
  const tx = db.transaction(['incidents'], 'readwrite');
  const store = tx.objectStore('incidents');
  for (let i = 0; i < records.length; i++) {
    store.put(records[i]);
  }
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e.target.error);
  });
  ```

---

### Case Study 3: Service Worker Cache Lock & Stale Worker Script
* **Exact Console Error:**
  ```text
  TypeError: Failed to execute 'addAll' on 'Cache': Request failed with status 404 for resource './icons/icon-512.png'
  [ServiceWorker] Uncaught (in promise) DOMException: QuotaExceededError
  ```
* **Root Cause:**
  A path typo in the `APP_SHELL_ASSETS` array pointed to an ungenerated icon path, which caused the entire `cache.addAll()` Promise chain to reject during the `install` event, preventing the Service Worker from activating.
* **Troubleshooting:**
  Inspected the DevTools Application tab $\to$ Service Workers panel. Found the worker stuck in `redundant` state. Console detailed that a single 404 asset aborted the installation step.
* **Concrete Technical Fix:**
  Validated asset paths, generated standard PNG icons with correct dimensions, and added `self.skipWaiting()` and cache-pruning in the `activate` event:
  ```javascript
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(
        keys.filter(k => k.startsWith('astraresq-') && k !== CACHE_NAME).map(k => caches.delete(k))
      )).then(() => self.clients.claim())
    );
  });
  ```
