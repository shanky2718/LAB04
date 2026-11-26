/**
 * ASTRARESQ – WEB WORKER ENGINE (worker.js)
 * Implements Task 6 & Parameter P1 Analysis Algorithms
 * 
 * Executed in background thread without blocking main UI rendering.
 * Provides granular progress reporting via postMessage.
 */

// Helper: Haversine distance in metres between two coordinates
function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in metres
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const phi1 = lat1 * toRad;
  const phi2 = lat2 * toRad;

  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(phi1) * Math.cos(phi2) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// -------------------------------------------------------------
// P1 ALGORITHM 0: Geographical Proximity Clustering (D = 50 + R meters)
// -------------------------------------------------------------
function analyzeProximityClustering(incidents, R, reportProgress) {
  const D = 50 + (R || 0); // Cluster threshold distance in metres
  const total = incidents.length;
  const clusters = [];
  const clusteredIncidentIds = new Set();
  const incidentClusterMap = {}; // incidentId -> clusterId

  // Spatial index grid for accelerated proximity search (grid cell size ~ D meters in degrees)
  // 1 degree latitude ~ 111,000 m. 1 degree longitude ~ 111,000 * cos(lat)
  const cellDeg = (D * 1.5) / 111000;
  const grid = new Map();

  for (let i = 0; i < total; i++) {
    const inc = incidents[i];
    const lat = inc.latitude;
    const lon = inc.longitude;
    if (lat == null || lon == null) continue;

    const cellX = Math.floor(lat / cellDeg);
    const cellY = Math.floor(lon / cellDeg);
    const key = `${cellX}:${cellY}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(inc);
  }

  let nextClusterId = 1;
  const visited = new Set();

  for (let i = 0; i < total; i++) {
    // Send progress in chunks
    if (i % 250 === 0 || i === total - 1) {
      reportProgress(Math.round(((i + 1) / total) * 100), `Evaluating proximity clusters (${i + 1}/${total})`);
    }

    const current = incidents[i];
    if (visited.has(current.id)) continue;
    if (current.latitude == null || current.longitude == null) continue;

    visited.add(current.id);
    const neighbors = [];

    // Search neighboring cells
    const cellX = Math.floor(current.latitude / cellDeg);
    const cellY = Math.floor(current.longitude / cellDeg);

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const key = `${cellX + dx}:${cellY + dy}`;
        const cellIncidents = grid.get(key);
        if (!cellIncidents) continue;

        for (const candidate of cellIncidents) {
          if (candidate.id === current.id) continue;
          const dist = haversineDistanceMeters(
            current.latitude, current.longitude,
            candidate.latitude, candidate.longitude
          );
          if (dist <= D) {
            neighbors.push({ incident: candidate, distance: dist });
          }
        }
      }
    }

    // If candidate has proximity neighbors within D metres, form/expand cluster
    if (neighbors.length > 0) {
      const clusterMembers = [current, ...neighbors.map(n => n.incident)];
      const clusterId = `CLUSTER-${nextClusterId++}`;
      
      // Calculate cluster centroid
      let sumLat = current.latitude;
      let sumLon = current.longitude;
      clusteredIncidentIds.add(current.id);
      incidentClusterMap[current.id] = clusterId;

      for (const neighbor of neighbors) {
        visited.add(neighbor.incident.id);
        clusteredIncidentIds.add(neighbor.incident.id);
        incidentClusterMap[neighbor.incident.id] = clusterId;
        sumLat += neighbor.incident.latitude;
        sumLon += neighbor.incident.longitude;
      }

      clusters.push({
        clusterId,
        memberCount: clusterMembers.length,
        centerLat: sumLat / clusterMembers.length,
        centerLon: sumLon / clusterMembers.length,
        radiusMeters: D,
        memberIds: clusterMembers.map(m => m.id),
        sampleCategory: current.category
      });
    }
  }

  return {
    algorithm: 'Geographical Proximity Clustering',
    code: 0,
    thresholdMeters: D,
    totalClusters: clusters.length,
    clusteredIncidentCount: clusteredIncidentIds.size,
    unclusteredCount: total - clusteredIncidentIds.size,
    clusters: clusters.slice(0, 50), // Send top clusters
    incidentClusterMap
  };
}

// -------------------------------------------------------------
// P1 ALGORITHM 1: Rolling Response-Time Statistics (W = 3 + (R % 5))
// -------------------------------------------------------------
function analyzeRollingStatistics(incidents, R, reportProgress) {
  const W = 3 + ((R || 0) % 5); // Window size
  const total = incidents.length;
  
  // Sort incidents chronologically by timestamp
  const sorted = [...incidents].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  
  const rollingSeries = [];
  let globalSum = 0;
  let globalMin = Infinity;
  let globalMax = -Infinity;

  for (let i = 0; i < total; i++) {
    if (i % 250 === 0 || i === total - 1) {
      reportProgress(Math.round(((i + 1) / total) * 100), `Computing rolling window stats (${i + 1}/${total})`);
    }

    const currentVal = Number(sorted[i].simulatedResponseTime) || 0;
    globalSum += currentVal;
    if (currentVal < globalMin) globalMin = currentVal;
    if (currentVal > globalMax) globalMax = currentVal;

    // Window slice: max(0, i - W + 1) to i + 1
    const startIdx = Math.max(0, i - W + 1);
    const windowSlice = sorted.slice(startIdx, i + 1);
    
    let windowSum = 0;
    let windowMin = Infinity;
    let windowMax = -Infinity;

    for (const item of windowSlice) {
      const val = Number(item.simulatedResponseTime) || 0;
      windowSum += val;
      if (val < windowMin) windowMin = val;
      if (val > windowMax) windowMax = val;
    }

    const windowAvg = Number((windowSum / windowSlice.length).toFixed(2));

    rollingSeries.push({
      incidentId: sorted[i].id,
      timestamp: sorted[i].timestamp,
      responseMinutes: currentVal,
      windowSize: windowSlice.length,
      rollingAvg: windowAvg,
      rollingMin: windowMin,
      rollingMax: windowMax,
      isWindowPeak: currentVal === windowMax && currentVal > windowAvg * 1.25
    });
  }

  const globalAvg = total > 0 ? Number((globalSum / total).toFixed(2)) : 0;
  const peakWindows = rollingSeries.filter(r => r.isWindowPeak);

  return {
    algorithm: 'Rolling Response-Time Statistics',
    code: 1,
    windowSizeW: W,
    globalAvg,
    globalMin: globalMin === Infinity ? 0 : globalMin,
    globalMax: globalMax === -Infinity ? 0 : globalMax,
    rollingSeries: rollingSeries.slice(0, 300), // Return representative series for charting
    peakWindowCount: peakWindows.length,
    recentAverages: rollingSeries.slice(-10).map(r => r.rollingAvg)
  };
}

// -------------------------------------------------------------
// P1 ALGORITHM 2: Response-Time Anomaly Detection (T = 1.5 + 0.25 * (R % 5))
// -------------------------------------------------------------
function analyzeResponseTimeAnomalies(incidents, R, reportProgress) {
  const T = Number((1.5 + 0.25 * ((R || 0) % 5)).toFixed(2)); // Z-Score threshold
  const total = incidents.length;

  if (total === 0) {
    return {
      algorithm: 'Response-Time Z-Score Anomaly Detection',
      code: 2,
      thresholdT: T,
      mean: 0,
      stdDev: 0,
      anomalyCount: 0,
      anomalies: []
    };
  }

  // Phase 1: Compute Mean
  let sum = 0;
  for (let i = 0; i < total; i++) {
    sum += Number(incidents[i].simulatedResponseTime) || 0;
  }
  const mean = sum / total;

  reportProgress(40, 'Computed statistical mean. Calculating variance...');

  // Phase 2: Compute Variance & Standard Deviation
  let varianceSum = 0;
  for (let i = 0; i < total; i++) {
    const diff = (Number(incidents[i].simulatedResponseTime) || 0) - mean;
    varianceSum += diff * diff;
  }
  const variance = varianceSum / total;
  const stdDev = Math.sqrt(variance) || 0.001; // Avoid divide by zero

  reportProgress(70, `Standard deviation computed (${stdDev.toFixed(2)}). Detecting outliers...`);

  // Phase 3: Z-score evaluation
  const anomalies = [];
  const anomalyMap = {}; // incidentId -> { zScore, direction }

  for (let i = 0; i < total; i++) {
    if (i % 250 === 0 || i === total - 1) {
      reportProgress(70 + Math.round(((i + 1) / total) * 30), `Evaluating z-scores (${i + 1}/${total})`);
    }

    const item = incidents[i];
    const val = Number(item.simulatedResponseTime) || 0;
    const zScore = (val - mean) / stdDev;

    if (Math.abs(zScore) > T) {
      const anomalyObj = {
        incidentId: item.id,
        category: item.category,
        priority: item.priority,
        simulatedResponseTime: val,
        zScore: Number(zScore.toFixed(3)),
        direction: zScore > 0 ? 'CRITICAL_LATENCY' : 'RAPID_ARRIVAL',
        deviationPercent: Number((((val - mean) / mean) * 100).toFixed(1))
      };
      anomalies.push(anomalyObj);
      anomalyMap[item.id] = anomalyObj;
    }
  }

  return {
    algorithm: 'Response-Time Z-Score Anomaly Detection',
    code: 2,
    thresholdT: T,
    mean: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    anomalyCount: anomalies.length,
    anomalyRate: Number(((anomalies.length / total) * 100).toFixed(2)),
    anomalies: anomalies.slice(0, 100),
    anomalyMap
  };
}

// -------------------------------------------------------------
// MAIN WORKER EVENT DISPATCHER
// -------------------------------------------------------------
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.action !== 'ANALYZE') return;

  const { incidents, R, P1, warningThreshold } = data;
  const startTime = performance.now();

  try {
    const reportProgress = (percent, statusText) => {
      self.postMessage({
        type: 'PROGRESS',
        percent: Math.min(100, Math.max(0, percent)),
        statusText,
        processedCount: Math.round((percent / 100) * (incidents ? incidents.length : 0)),
        totalCount: incidents ? incidents.length : 0
      });
    };

    reportProgress(5, 'Worker initialized. Validating incident payload...');

    if (!Array.isArray(incidents) || incidents.length === 0) {
      self.postMessage({
        type: 'COMPLETE',
        results: { empty: true, message: 'No incidents provided for analysis.' },
        metrics: { executionTimeMs: performance.now() - startTime, recordCount: 0 }
      });
      return;
    }

    // Execute the exact algorithm based on P1 (0, 1, or 2)
    let analysisResult;
    const activeP1 = Number(P1) % 3;

    if (activeP1 === 0) {
      analysisResult = analyzeProximityClustering(incidents, Number(R) || 0, reportProgress);
    } else if (activeP1 === 1) {
      analysisResult = analyzeRollingStatistics(incidents, Number(R) || 0, reportProgress);
    } else if (activeP1 === 2) {
      analysisResult = analyzeResponseTimeAnomalies(incidents, Number(R) || 0, reportProgress);
    }

    // Additional cross-domain analysis: Simulated Emergency Efficiency Index
    const highLatencyIncidents = incidents.filter(
      inc => Number(inc.simulatedResponseTime) > (Number(warningThreshold) || 12.0)
    );

    // Distribution by priority
    const priorityBreakdown = {
      'P1 - Critical': 0,
      'P2 - High': 0,
      'P3 - Medium': 0,
      'P4 - Low': 0
    };
    for (const inc of incidents) {
      if (priorityBreakdown[inc.priority] !== undefined) {
        priorityBreakdown[inc.priority]++;
      }
    }

    // Distribution by category
    const categoryBreakdown = {};
    for (const inc of incidents) {
      categoryBreakdown[inc.category] = (categoryBreakdown[inc.category] || 0) + 1;
    }

    const endTime = performance.now();
    const executionTimeMs = Number((endTime - startTime).toFixed(2));

    reportProgress(100, 'Analysis complete. Compiling intelligence payload...');

    self.postMessage({
      type: 'COMPLETE',
      results: {
        ...analysisResult,
        highLatencyCount: highLatencyIncidents.length,
        priorityBreakdown,
        categoryBreakdown,
        totalAnalyzed: incidents.length
      },
      metrics: {
        executionTimeMs,
        recordCount: incidents.length,
        algorithmCode: activeP1,
        algorithmName: analysisResult.algorithm,
        thread: 'Web Worker (Background Thread)'
      }
    });

  } catch (error) {
    self.postMessage({
      type: 'ERROR',
      error: error.message || 'Worker computational error occurred.'
    });
  }
});
