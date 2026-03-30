function calcMean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function calcMedian(arr) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function calcMode(arr) {
  if (!arr.length) return 0;
  const rounded = arr.map(v => Math.round(v * 10) / 10);
  const freq = {};
  rounded.forEach(v => (freq[v] = (freq[v] || 0) + 1));
  let maxFreq = 0, mode = rounded[0];
  for (const [val, count] of Object.entries(freq)) {
    if (count > maxFreq) { maxFreq = count; mode = parseFloat(val); }
  }
  return mode;
}

function calcRange(arr) {
  if (!arr.length) return 0;
  return Math.max(...arr) - Math.min(...arr);
}

function calcStdDev(arr) {
  if (!arr.length) return 0;
  const mean = calcMean(arr);
  const variance = arr.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / arr.length;
  return Math.sqrt(variance);
}

function calcMin(arr) { return arr.length ? Math.min(...arr) : 0; }
function calcMax(arr) { return arr.length ? Math.max(...arr) : 0; }

function calcIQR(arr) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const q1 = calcMedian(sorted.slice(0, Math.floor(sorted.length / 2)));
  const q3 = calcMedian(sorted.slice(Math.ceil(sorted.length / 2)));
  return q3 - q1;
}

function getStats(arr) {
  const clean = arr.filter(v => v !== null && v !== undefined && !isNaN(v));
  return {
    mean:   calcMean(clean),
    median: calcMedian(clean),
    mode:   calcMode(clean),
    range:  calcRange(clean),
    stdDev: calcStdDev(clean),
    min:    calcMin(clean),
    max:    calcMax(clean),
    iqr:    calcIQR(clean),
  };
}