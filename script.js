const DEFAULT_LAT = 61.4991;
const DEFAULT_LON = 23.7871;
const BASE_URL = "https://api.open-meteo.com/v1/forecast";
const GEO_URL  = "https://geocoding-api.open-meteo.com/v1/search";

const MEASUREMENTS = {
  temperature_2m:        { label: "Temperature",  unit: "°C",   color: "#f97316" },
  precipitation:         { label: "Precipitation",unit: "mm",   color: "#38bdf8" },
  windspeed_10m:         { label: "Wind Speed",   unit: "km/h", color: "#a78bfa" },
  relativehumidity_2m:   { label: "Humidity",     unit: "%",    color: "#34d399" },
  apparent_temperature:  { label: "Feels Like",   unit: "°C",   color: "#fb923c" },
  cloudcover:            { label: "Cloud Cover",  unit: "%",    color: "#94a3b8" },
  surface_pressure:      { label: "Pressure",     unit: "hPa",  color: "#e879f9" },
};

const TIMESPANS = [
  { label: "Latest 20", key: "latest20", pastDays: 1,  forecastDays: 0 },
  { label: "24 Hours",  key: "24h",      pastDays: 1,  forecastDays: 0 },
  { label: "48 Hours",  key: "48h",      pastDays: 2,  forecastDays: 0 },
  { label: "72 Hours",  key: "72h",      pastDays: 3,  forecastDays: 0 },
  { label: "1 Week",    key: "1w",       pastDays: 7,  forecastDays: 0 },
  { label: "1 Month",   key: "1m",       pastDays: 30, forecastDays: 0 },
];

let state = {
  lat: DEFAULT_LAT, lon: DEFAULT_LON,
  locationName: "Tampere, Finland",
  v1Measurement: "temperature_2m",
  v1StartDate: null, v1EndDate: null,
  v2Measurement: "precipitation", v2Timespan: "latest20", v2Chart: null,
  v3Measurement: "windspeed_10m", v3Timespan: "latest20", v3Chart: null,
};

async function fetchWeatherData({ lat, lon, measurement, pastDays = 1, forecastDays = 0, startDate = null, endDate = null }) {
  let url = `${BASE_URL}?latitude=${lat}&longitude=${lon}&hourly=${measurement}&timezone=auto&forecast_days=${forecastDays}`;
  if (startDate && endDate) url += `&start_date=${startDate}&end_date=${endDate}`;
  else url += `&past_days=${pastDays}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("API error");
  return res.json();
}

async function searchLocation(query) {
  const res = await fetch(`${GEO_URL}?name=${encodeURIComponent(query)}&count=5&language=en&format=json`);
  if (!res.ok) throw new Error("Geocoding error");
  return res.json();
}

function getLastN(times, values, n) {
  return times.map((t, i) => ({ time: t, value: values[i] }))
    .filter(p => p.value !== null).slice(-n);
}

function aggregateHourly(times, values) {
  const map = {};
  times.forEach((t, i) => {
    if (values[i] === null) return;
    if (!map[t]) map[t] = [];
    map[t].push(values[i]);
  });
  return Object.entries(map).map(([time, vals]) => ({ time, value: calcMean(vals) }));
}

function formatTime(iso) {
  return new Date(iso).toLocaleString("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}


async function handleLocationSearch() {
  const q = document.getElementById("locationSearch").value.trim();
  if (!q) return;
  const dropdown = document.getElementById("locationDropdown");
  dropdown.innerHTML = '<div class="loc-item">Searching…</div>';
  dropdown.style.display = "block";
  try {
    const data = await searchLocation(q);
    if (!data.results?.length) { dropdown.innerHTML = '<div class="loc-item">No results</div>'; return; }
    dropdown.innerHTML = data.results.map(r =>
      `<div class="loc-item" data-lat="${r.latitude}" data-lon="${r.longitude}" data-name="${r.name}, ${r.country}">
        <span class="loc-name">${r.name}</span>
        <span class="loc-country">${r.admin1 || ""}, ${r.country}</span>
      </div>`
    ).join("");
    dropdown.querySelectorAll(".loc-item").forEach(el => {
      el.addEventListener("click", () => {
        state.lat = parseFloat(el.dataset.lat);
        state.lon = parseFloat(el.dataset.lon);
        state.locationName = el.dataset.name;
        document.getElementById("locationSearch").value = el.dataset.name;
        document.getElementById("currentLocation").textContent = el.dataset.name;
        dropdown.style.display = "none";
        refreshAll();
      });
    });
  } catch { dropdown.innerHTML = '<div class="loc-item">Error</div>'; }
}


let v1Chart = null;

async function loadView1() {
  const m = state.v1Measurement;
  const meta = MEASUREMENTS[m];
  setLoading("v1Loading", true); setError("v1Error", null);
  try {
    const data = state.v1StartDate && state.v1EndDate
      ? await fetchWeatherData({ lat: state.lat, lon: state.lon, measurement: m, startDate: state.v1StartDate, endDate: state.v1EndDate })
      : await fetchWeatherData({ lat: state.lat, lon: state.lon, measurement: m, pastDays: 1 });

    const times = data.hourly.time, values = data.hourly[m];
    const readings = (state.v1StartDate && state.v1EndDate)
      ? times.map((t, i) => ({ time: t, value: values[i] })).filter(p => p.value !== null)
      : getLastN(times, values, 20);

    renderTable("v1Table", readings, meta);
    renderChart("v1Chart", "line", readings, meta, c => v1Chart = c, v1Chart);
  } catch { setError("v1Error", "Failed to load data."); }
  finally { setLoading("v1Loading", false); }
}


async function loadDynamicView(n) {
  const m = state[`v${n}Measurement`];
  const tsKey = state[`v${n}Timespan`];
  const ts = TIMESPANS.find(t => t.key === tsKey);
  const meta = MEASUREMENTS[m];
  setLoading(`v${n}Loading`, true); setError(`v${n}Error`, null);
  try {
    const data = await fetchWeatherData({ lat: state.lat, lon: state.lon, measurement: m, pastDays: ts.pastDays, forecastDays: ts.forecastDays });
    const times = data.hourly.time, values = data.hourly[m];
    const readings = tsKey === "latest20" ? getLastN(times, values, 20) : aggregateHourly(times, values);
    const stats = getStats(readings.map(r => r.value).filter(v => v !== null));

    renderTable(`v${n}Table`, readings, meta);
    const chartType = n === 2 ? "bar" : "line";
    renderChart(`v${n}Chart`, chartType, readings, meta, c => state[`v${n}Chart`] = c, state[`v${n}Chart`]);
    renderStats(`v${n}Stats`, stats, meta);
  } catch { setError(`v${n}Error`, "Failed to load data."); }
  finally { setLoading(`v${n}Loading`, false); }
}


function renderTable(tableId, readings, meta) {
  document.querySelector(`#${tableId} tbody`).innerHTML =
    readings.map((r, i) => `
      <tr style="animation-delay:${i * 25}ms">
        <td>${i + 1}</td>
        <td>${formatTime(r.time)}</td>
        <td class="val-cell" style="color:${meta.color}">${r.value !== null ? r.value.toFixed(2) : "N/A"} <span class="unit">${meta.unit}</span></td>
      </tr>`).join("");
}

function renderChart(canvasId, type, readings, meta, setter, existing) {
  const ctx = document.getElementById(canvasId).getContext("2d");
  if (existing) existing.destroy();
  setter(new Chart(ctx, {
    type,
    data: {
      labels: readings.map(r => formatTime(r.time)),
      datasets: [{
        label: `${meta.label} (${meta.unit})`,
        data: readings.map(r => r.value),
        borderColor: meta.color,
        backgroundColor: meta.color + (type === "bar" ? "99" : "22"),
        borderWidth: type === "bar" ? 0 : 2,
        pointBackgroundColor: meta.color,
        pointRadius: type === "line" ? 3 : 0,
        tension: 0.4, fill: type === "line",
        borderRadius: type === "bar" ? 4 : 0,
      }]
    },
    options: chartOptions(meta.unit),
  }));
}

function renderStats(containerId, stats, meta) {
  const items = [
    { label: "Mean",       key: "mean",   icon: "⌀", desc: "Average value" },
    { label: "Median",     key: "median", icon: "∥", desc: "Middle value" },
    { label: "Mode",       key: "mode",   icon: "♦", desc: "Most frequent" },
    { label: "Range",      key: "range",  icon: "↔", desc: "Max − Min" },
    { label: "Std Dev",    key: "stdDev", icon: "σ", desc: "Data spread" },
    { label: "Minimum",    key: "min",    icon: "▼", desc: "Lowest reading" },
    { label: "Maximum",    key: "max",    icon: "▲", desc: "Highest reading" },
    { label: "IQR (Bonus)",key: "iqr",   icon: "◈", desc: "Q3 − Q1 spread" },
  ];
  document.getElementById(containerId).innerHTML = items.map(s => `
    <div class="stat-card">
      <div class="stat-icon" style="color:${meta.color}">${s.icon}</div>
      <div class="stat-label">${s.label}</div>
      <div class="stat-value" style="color:${meta.color}">${stats[s.key].toFixed(2)} <span class="stat-unit">${meta.unit}</span></div>
      <div class="stat-desc">${s.desc}</div>
    </div>`).join("");
}

function chartOptions(unit) {
  return {
    responsive: true, maintainAspectRatio: false,
    interaction: { intersect: false, mode: "index" },
    plugins: {
      legend: { labels: { color: "#cbd5e1", font: { family: "'Space Mono',monospace", size: 11 } } },
      tooltip: {
        backgroundColor: "#0f172a", borderColor: "#334155", borderWidth: 1,
        titleColor: "#94a3b8", bodyColor: "#f1f5f9",
        callbacks: { label: ctx => ` ${ctx.parsed.y?.toFixed(2)} ${unit}` }
      }
    },
    scales: {
      x: { ticks: { color: "#64748b", font: { family: "'Space Mono',monospace", size: 9 }, maxRotation: 45 }, grid: { color: "#1e293b" } },
      y: { ticks: { color: "#64748b", font: { family: "'Space Mono',monospace", size: 10 }, callback: v => `${v} ${unit}` }, grid: { color: "#1e293b" } }
    }
  };
}


function setLoading(id, on) { const el = document.getElementById(id); if (el) el.style.display = on ? "flex" : "none"; }
function setError(id, msg)  { const el = document.getElementById(id); if (!el) return; el.textContent = msg || ""; el.style.display = msg ? "block" : "none"; }
function refreshAll() { loadView1(); loadDynamicView(2); loadDynamicView(3); }

function showView(viewId) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.getElementById(viewId).classList.add("active");
  document.querySelector(`[data-view="${viewId}"]`).classList.add("active");
  if (viewId === "view1") loadView1();
  if (viewId === "view2") loadDynamicView(2);
  if (viewId === "view3") loadDynamicView(3);
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach(btn =>
    btn.addEventListener("click", () => showView(btn.dataset.view))
  );

  document.getElementById("locationSearchBtn").addEventListener("click", handleLocationSearch);
  document.getElementById("locationSearch").addEventListener("keydown", e => { if (e.key === "Enter") handleLocationSearch(); });
  document.addEventListener("click", e => {
    if (!e.target.closest(".location-wrapper"))
      document.getElementById("locationDropdown").style.display = "none";
  });

  const v1Select = document.getElementById("v1MeasureSelect");
  Object.entries(MEASUREMENTS).forEach(([key, meta]) => {
    const opt = document.createElement("option");
    opt.value = key; opt.textContent = meta.label;
    if (key === state.v1Measurement) opt.selected = true;
    v1Select.appendChild(opt);
  });
  v1Select.addEventListener("change", e => { state.v1Measurement = e.target.value; loadView1(); });
  document.getElementById("v1StartDate").addEventListener("change", e => { state.v1StartDate = e.target.value; loadView1(); });
  document.getElementById("v1EndDate").addEventListener("change",   e => { state.v1EndDate   = e.target.value; loadView1(); });
  document.getElementById("v1ResetDate").addEventListener("click",  () => {
    state.v1StartDate = state.v1EndDate = null;
    document.getElementById("v1StartDate").value = "";
    document.getElementById("v1EndDate").value = "";
    loadView1();
  });

  const today = new Date(), threeDaysAgo = new Date(today);
  threeDaysAgo.setDate(today.getDate() - 3);
  document.getElementById("v1EndDate").value   = today.toISOString().split("T")[0];
  document.getElementById("v1StartDate").value = threeDaysAgo.toISOString().split("T")[0];

  setupDynView(2, "precipitation");
  setupDynView(3, "windspeed_10m");
  showView("view1");
});

function setupDynView(n, defaultMeasure) {
  const sel = document.getElementById(`v${n}MeasureSelect`);
  const tsContainer = document.getElementById(`v${n}Timespans`);
  Object.entries(MEASUREMENTS).forEach(([key, meta]) => {
    const opt = document.createElement("option");
    opt.value = key; opt.textContent = meta.label;
    if (key === defaultMeasure) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener("change", e => { state[`v${n}Measurement`] = e.target.value; loadDynamicView(n); });
  TIMESPANS.forEach(ts => {
    const btn = document.createElement("button");
    btn.className = `ts-btn${ts.key === state[`v${n}Timespan`] ? " active" : ""}`;
    btn.textContent = ts.label; btn.dataset.key = ts.key;
    btn.addEventListener("click", () => {
      tsContainer.querySelectorAll(".ts-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      state[`v${n}Timespan`] = ts.key;
      loadDynamicView(n);
    });
    tsContainer.appendChild(btn);
  });
}