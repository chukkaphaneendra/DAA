const API_BASE = "http://127.0.0.1:8000";

/* -----------------------------
   DOM ELEMENTS
----------------------------- */
const runNameInput = document.getElementById("runName");
const strategySelect = document.getElementById("strategySelect");

const robotXInput = document.getElementById("robotX");
const robotYInput = document.getElementById("robotY");
const addRobotBtn = document.getElementById("addRobotBtn");

const batchRobotsInput = document.getElementById("batchRobots");
const addBatchBtn = document.getElementById("addBatchBtn");

const simulateBtn = document.getElementById("simulateBtn");
const clearBtn = document.getElementById("clearBtn");
const exportBtn = document.getElementById("exportBtn");

const robotList = document.getElementById("robotList");
const robotCount = document.getElementById("robotCount");
const message = document.getElementById("message");
const previewArea = document.getElementById("previewArea");

const playAnimationBtn = document.getElementById("playAnimationBtn");
const pauseAnimationBtn = document.getElementById("pauseAnimationBtn");
const stopAnimationBtn = document.getElementById("stopAnimationBtn");
const stepBackBtn = document.getElementById("stepBackBtn");
const stepForwardBtn = document.getElementById("stepForwardBtn");
const speedSelect = document.getElementById("speedSelect");
const timeLabel = document.getElementById("timeLabel");
const maxTimeLabel = document.getElementById("maxTimeLabel");
const timeScrubber = document.getElementById("timeScrubber");
const gridArea = document.getElementById("gridArea");

const searchRunInput = document.getElementById("searchRunInput");
const searchRunBtn = document.getElementById("searchRunBtn");
const loadHistoryBtn = document.getElementById("loadHistoryBtn");
const historyArea = document.getElementById("historyArea");

const compareRunA = document.getElementById("compareRunA");
const compareRunB = document.getElementById("compareRunB");
const compareBtn = document.getElementById("compareBtn");
const compareResult = document.getElementById("compareResult");

const totalSimulationsEl = document.getElementById("totalSimulations");
const totalRobotsEl = document.getElementById("totalRobots");
const avgMakespanEl = document.getElementById("avgMakespan");

const tabButtons = document.querySelectorAll(".tab-btn");
const tabPanes = document.querySelectorAll(".tab-pane");

/* -----------------------------
   APP STATE
----------------------------- */
let robots = [];
let currentSimulation = null;
let animationTimer = null;
let currentTime = 0;
let maxAnimationTime = 0;
let historyCache = [];
let comparisonRunsCache = new Map();

/* -----------------------------
   HELPERS
----------------------------- */
function showMessage(text, type = "success") {
  if (!message) return;
  message.className = `message ${type}`;
  message.innerHTML = text;
}

function clearMessage() {
  if (!message) return;
  message.className = "message";
  message.innerHTML = "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setButtonLoading(button, isLoading, loadingText, normalHtml) {
  if (!button) return;
  button.disabled = isLoading;
  button.innerHTML = isLoading
    ? `<span class="loading"></span> ${loadingText}`
    : normalHtml;
}

function safeNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function cloneData(data) {
  return JSON.parse(JSON.stringify(data));
}

/* -----------------------------
   TAB SYSTEM
----------------------------- */
function switchTab(tabName) {
  tabButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });

  tabPanes.forEach((pane) => {
    pane.classList.toggle("active", pane.id === `${tabName}-tab`);
  });
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    switchTab(btn.dataset.tab);
  });
});

/* -----------------------------
   ROBOT LIST
----------------------------- */
function updateRobotCount() {
  if (robotCount) robotCount.textContent = robots.length;
}

function renderRobotList() {
  if (!robotList) return;

  robotList.innerHTML = "";

  if (robots.length === 0) {
    robotList.innerHTML = `<li class="placeholder-text">No robots added yet.</li>`;
    updateRobotCount();
    return;
  }

  robots.forEach((robot, index) => {
    const li = document.createElement("li");
    li.className = "robot-item";
    li.innerHTML = `
      <span>
        <strong>Robot ${index + 1}</strong> → (${robot.x}, ${robot.y})
      </span>
      <button type="button" onclick="removeRobot(${index})">
        <i class="fas fa-times"></i> Remove
      </button>
    `;
    robotList.appendChild(li);
  });

  updateRobotCount();
}

function isDuplicateRobot(x, y) {
  return robots.some((robot) => robot.x === x && robot.y === y);
}

function validateRobot(x, y) {
  if (Number.isNaN(x) || Number.isNaN(y)) {
    return "Please enter valid X and Y coordinates.";
  }
  if (x === 0 && y === 0) {
    return "A robot cannot start at the packing station (0,0).";
  }
  if (isDuplicateRobot(x, y)) {
    return `Robot at (${x}, ${y}) already exists.`;
  }
  if (robots.length >= 50) {
    return "Maximum 50 robots allowed in one simulation.";
  }
  return null;
}

function addRobot() {
  clearMessage();

  const x = parseInt(robotXInput?.value ?? "", 10);
  const y = parseInt(robotYInput?.value ?? "", 10);

  const error = validateRobot(x, y);
  if (error) {
    showMessage(error, "error");
    return;
  }

  robots.push({ x, y });

  if (robotXInput) robotXInput.value = "";
  if (robotYInput) robotYInput.value = "";

  renderRobotList();
  updateStatsPreviewOnly();
  showMessage(`Robot (${x}, ${y}) added successfully.`, "success");
}

function parseBatchLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^\s*(-?\d+)\s*,\s*(-?\d+)\s*$/);
  if (!match) return { error: `Invalid format: "${trimmed}"` };

  return {
    x: parseInt(match[1], 10),
    y: parseInt(match[2], 10)
  };
}

function addBatchRobots() {
  clearMessage();

  const raw = batchRobotsInput?.value?.trim() || "";
  if (!raw) {
    showMessage("Please enter batch robot coordinates first.", "error");
    return;
  }

  const lines = raw.split("\n");
  const newRobots = [];
  const errors = [];

  for (const line of lines) {
    const parsed = parseBatchLine(line);
    if (!parsed) continue;

    if (parsed.error) {
      errors.push(parsed.error);
      continue;
    }

    const duplicateInBatch = newRobots.some(
      (r) => r.x === parsed.x && r.y === parsed.y
    );

    const error = validateRobot(parsed.x, parsed.y) ||
      (duplicateInBatch ? `Robot at (${parsed.x}, ${parsed.y}) is duplicate in batch.` : null);

    if (error) {
      errors.push(error);
      continue;
    }

    newRobots.push({ x: parsed.x, y: parsed.y });
  }

  if (errors.length > 0) {
    showMessage(errors.slice(0, 5).join("<br>"), "error");
    return;
  }

  robots.push(...newRobots);
  if (batchRobotsInput) batchRobotsInput.value = "";

  renderRobotList();
  updateStatsPreviewOnly();
  showMessage(`${newRobots.length} robots added successfully.`, "success");
}

function removeRobot(index) {
  robots.splice(index, 1);
  renderRobotList();
  updateStatsPreviewOnly();
  showMessage("Robot removed.", "success");
}

function clearAll() {
  robots = [];
  currentSimulation = null;
  currentTime = 0;
  maxAnimationTime = 0;

  if (runNameInput) runNameInput.value = "Robots Go Run";
  if (strategySelect) strategySelect.value = "best";
  if (robotXInput) robotXInput.value = "";
  if (robotYInput) robotYInput.value = "";
  if (batchRobotsInput) batchRobotsInput.value = "";

  renderRobotList();
  clearPreview();
  clearGrid();
  stopAnimation();
  clearMessage();

  if (timeLabel) timeLabel.textContent = "Time: 0";
  if (maxTimeLabel) maxTimeLabel.textContent = "/ 0";
  if (timeScrubber) {
    timeScrubber.min = 0;
    timeScrubber.max = 0;
    timeScrubber.value = 0;
  }

  showMessage("All inputs cleared.", "success");
}

function clearPreview() {
  if (!previewArea) return;
  previewArea.innerHTML = `<p class="placeholder-text">Run a simulation to see preview</p>`;
}

/* -----------------------------
   SIMULATION RESULT RENDERING
----------------------------- */
function formatPath(path) {
  return path.map((p) => `(${p.x}, ${p.y})`).join(" → ");
}

function renderPreview(data) {
  if (!previewArea) return;

  if (!data || !Array.isArray(data.robots) || data.robots.length === 0) {
    clearPreview();
    return;
  }

  const cards = data.robots.map((robot) => {
    return `
      <div class="history-card">
        <h3>Robot ${robot.robot_index}</h3>
        <div class="run-metrics">
          <div class="metric">
            <div class="label">Start</div>
            <div class="value">(${robot.start_x}, ${robot.start_y})</div>
          </div>
          <div class="metric">
            <div class="label">Launch</div>
            <div class="value">${robot.launch_time}</div>
          </div>
          <div class="metric">
            <div class="label">Arrival</div>
            <div class="value">${robot.arrival_time}</div>
          </div>
          <div class="metric">
            <div class="label">Complete</div>
            <div class="value">${robot.completion_time}</div>
          </div>
        </div>
        <p><strong>Path Length:</strong> ${robot.path_length}</p>
        <p style="margin-top:10px;"><strong>Path:</strong></p>
        <div style="margin-top:8px; padding:12px; background:#edf2f7; border-radius:10px; line-height:1.7;">
          ${escapeHtml(formatPath(robot.path))}
        </div>
      </div>
    `;
  }).join("");

  previewArea.innerHTML = `
    <div class="history-card good-performance">
      <h3>${escapeHtml(data.run_name || "Simulation Result")}</h3>
      <div class="run-metrics">
        <div class="metric">
          <div class="label">Run ID</div>
          <div class="value">${data.run_id ?? data.id ?? "-"}</div>
        </div>
        <div class="metric">
          <div class="label">Strategy</div>
          <div class="value">${escapeHtml(data.strategy_used || "-")}</div>
        </div>
        <div class="metric">
          <div class="label">Robots</div>
          <div class="value">${data.total_robots}</div>
        </div>
        <div class="metric">
          <div class="label">Makespan</div>
          <div class="value">${data.makespan}</div>
        </div>
      </div>
    </div>
    <div class="history-grid">
      ${cards}
    </div>
  `;
}

/* -----------------------------
   VISUALIZATION
----------------------------- */
function clearGrid() {
  if (gridArea) gridArea.innerHTML = "";
}

function getSimulationBounds(simulation) {
  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;

  simulation.robots.forEach((robot) => {
    robot.path.forEach((point) => {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
    });
  });

  return { minX, maxX, minY, maxY };
}

function getRobotPositionAtTime(robot, t) {
  if (t < robot.launch_time) return null;

  const localTime = t - robot.launch_time;
  if (localTime >= 0 && localTime < robot.path.length) {
    return robot.path[localTime];
  }

  return null;
}

function getRobotTrailUpToTime(robot, t) {
  if (t < robot.launch_time) return [];
  const localTime = t - robot.launch_time;
  const endIndex = Math.min(localTime, robot.path.length - 1);
  if (endIndex < 0) return [];
  return robot.path.slice(0, endIndex + 1);
}

function drawGrid(simulation, t = 0) {
  if (!gridArea || !simulation || !Array.isArray(simulation.robots) || simulation.robots.length === 0) {
    clearGrid();
    return;
  }

  const bounds = getSimulationBounds(simulation);
  const { minX, maxX, minY, maxY } = bounds;
  const cols = maxX - minX + 1;

  gridArea.style.gridTemplateColumns = `repeat(${cols}, 60px)`;
  gridArea.innerHTML = "";

  for (let y = maxY; y >= minY; y--) {
    for (let x = minX; x <= maxX; x++) {
      const cell = document.createElement("div");
      cell.className = "grid-cell";

      const label = `<div class="grid-label">(${x},${y})</div>`;

      if (x === 0 && y === 0) {
        cell.classList.add("station");
        cell.innerHTML = `<strong>P</strong>${label}`;
      } else {
        cell.innerHTML = label;
      }

      let robotPlaced = false;

      simulation.robots.forEach((robot) => {
        const position = getRobotPositionAtTime(robot, t);
        if (position && position.x === x && position.y === y) {
          cell.innerHTML = `<div class="robot-marker">R${robot.robot_index}</div>${label}`;
          if (x === 0 && y === 0) cell.classList.add("station");
          robotPlaced = true;
        }
      });

      if (!robotPlaced) {
        const hasTrail = simulation.robots.some((robot) => {
          const trail = getRobotTrailUpToTime(robot, t);
          return trail.some((point) => point.x === x && point.y === y) && !(x === 0 && y === 0);
        });

        if (hasTrail) {
          const trailMarker = document.createElement("div");
          trailMarker.className = "trail-marker";
          cell.appendChild(trailMarker);
        }
      }

      gridArea.appendChild(cell);
    }
  }

  if (timeLabel) timeLabel.textContent = `Time: ${t}`;
  if (timeScrubber) timeScrubber.value = t;
}

function prepareVisualization(simulation) {
  currentSimulation = cloneData(simulation);
  currentTime = 0;
  maxAnimationTime = safeNumber(simulation.makespan, 0);

  if (timeScrubber) {
    timeScrubber.min = 0;
    timeScrubber.max = maxAnimationTime;
    timeScrubber.value = 0;
  }

  if (maxTimeLabel) maxTimeLabel.textContent = `/ ${maxAnimationTime}`;
  if (timeLabel) timeLabel.textContent = "Time: 0";

  stopAnimation();
  drawGrid(currentSimulation, 0);
}

function playAnimation() {
  if (!currentSimulation) {
    showMessage("Run a simulation first or load one from history.", "error");
    return;
  }

  stopAnimation();

  const speed = safeNumber(speedSelect?.value || 1000, 1000);

  animationTimer = setInterval(() => {
    if (currentTime >= maxAnimationTime) {
      stopAnimation();
      return;
    }

    currentTime += 1;
    drawGrid(currentSimulation, currentTime);
  }, speed);
}

function pauseAnimation() {
  stopAnimation();
  showMessage("Animation paused.", "warning");
}

function stopAnimation() {
  if (animationTimer) {
    clearInterval(animationTimer);
    animationTimer = null;
  }
}

function resetAnimation() {
  if (!currentSimulation) return;
  stopAnimation();
  currentTime = 0;
  drawGrid(currentSimulation, 0);
}

function stepBackward() {
  if (!currentSimulation) return;
  stopAnimation();
  currentTime = Math.max(0, currentTime - 1);
  drawGrid(currentSimulation, currentTime);
}

function stepForward() {
  if (!currentSimulation) return;
  stopAnimation();
  currentTime = Math.min(maxAnimationTime, currentTime + 1);
  drawGrid(currentSimulation, currentTime);
}

/* -----------------------------
   BACKEND CALLS
----------------------------- */
async function runSimulation() {
  clearMessage();

  const run_name = runNameInput?.value?.trim() || "Robots Go Run";
  const strategy = strategySelect?.value || "best";

  if (robots.length === 0) {
    showMessage("Please add at least one robot.", "error");
    return;
  }

  try {
    setButtonLoading(
      simulateBtn,
      true,
      "Running...",
      `<i class="fas fa-play"></i> Run Simulation`
    );

    if (addRobotBtn) addRobotBtn.disabled = true;
    if (clearBtn) clearBtn.disabled = true;
    if (addBatchBtn) addBatchBtn.disabled = true;

    const response = await fetch(`${API_BASE}/simulate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        run_name,
        strategy,
        robots
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Simulation failed.");
    }

    currentSimulation = cloneData(data);
    renderPreview(data);
    prepareVisualization(data);
    switchTab("simulator");
    showMessage("Simulation completed and saved to database.", "success");

    await Promise.all([loadHistory(true), refreshDashboardStats(), populateCompareDropdowns()]);
  } catch (error) {
    console.error(error);
    showMessage(`Error: ${escapeHtml(error.message)}`, "error");
  } finally {
    setButtonLoading(
      simulateBtn,
      false,
      "Running...",
      `<i class="fas fa-play"></i> Run Simulation`
    );

    if (addRobotBtn) addRobotBtn.disabled = false;
    if (clearBtn) clearBtn.disabled = false;
    if (addBatchBtn) addBatchBtn.disabled = false;
  }
}

async function loadHistory(silent = false) {
  try {
    setButtonLoading(
      loadHistoryBtn,
      true,
      "Loading...",
      `<i class="fas fa-sync-alt"></i> Refresh`
    );

    const response = await fetch(`${API_BASE}/runs`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Failed to load history.");
    }

    historyCache = Array.isArray(data) ? data : [];
    renderHistoryList(historyCache);

    if (!silent) {
      showMessage("History loaded successfully.", "success");
    }

    await populateCompareDropdowns();
    updateDashboardStatsFromHistory();
  } catch (error) {
    console.error(error);
    if (!silent) {
      showMessage(`Error: ${escapeHtml(error.message)}`, "error");
    }
  } finally {
    setButtonLoading(
      loadHistoryBtn,
      false,
      "Loading...",
      `<i class="fas fa-sync-alt"></i> Refresh`
    );
  }
}

function renderHistoryList(data) {
  if (!historyArea) return;

  if (!data || data.length === 0) {
    historyArea.innerHTML = `<p class="placeholder-text">No saved runs found.</p>`;
    return;
  }

  const html = data.map((run) => {
    const perfClass =
      run.makespan <= 5 ? "good-performance" :
      run.makespan <= 10 ? "medium-performance" :
      "poor-performance";

    return `
      <div class="history-card ${perfClass}">
        <h3>${escapeHtml(run.run_name)}</h3>
        <div class="run-metrics">
          <div class="metric">
            <div class="label">Run ID</div>
            <div class="value">${run.id}</div>
          </div>
          <div class="metric">
            <div class="label">Robots</div>
            <div class="value">${run.total_robots}</div>
          </div>
          <div class="metric">
            <div class="label">Makespan</div>
            <div class="value">${run.makespan}</div>
          </div>
          <div class="metric">
            <div class="label">Created</div>
            <div class="value">${new Date(run.created_at).toLocaleDateString()}</div>
          </div>
        </div>
        <div class="action-bar">
          <button type="button" onclick="loadRunDetails(${run.id})" class="primary">
            <i class="fas fa-eye"></i> View
          </button>
          <button type="button" onclick="deleteRun(${run.id})" class="secondary">
            <i class="fas fa-trash"></i> Delete
          </button>
        </div>
      </div>
    `;
  }).join("");

  historyArea.innerHTML = html;
}

async function searchRuns() {
  clearMessage();

  const q = searchRunInput?.value?.trim();
  if (!q) {
    showMessage("Please enter a run name to search.", "error");
    return;
  }

  try {
    setButtonLoading(searchRunBtn, true, "Searching...", `Search`);

    const response = await fetch(`${API_BASE}/runs/search?q=${encodeURIComponent(q)}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Search failed.");
    }

    renderHistoryList(data);

    if (!data.length) {
      showMessage(`No runs found for "${escapeHtml(q)}".`, "warning");
    } else {
      showMessage(`Found ${data.length} run(s).`, "success");
    }
  } catch (error) {
    console.error(error);
    showMessage(`Error: ${escapeHtml(error.message)}`, "error");
  } finally {
    setButtonLoading(searchRunBtn, false, "Searching...", `Search`);
  }
}

async function loadRunDetails(runId) {
  clearMessage();

  try {
    const response = await fetch(`${API_BASE}/runs/${runId}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Failed to load run details.");
    }

    const runData = {
      run_id: data.id,
      id: data.id,
      run_name: data.run_name,
      strategy_used: data.strategy_used || "saved",
      total_robots: data.total_robots,
      makespan: data.makespan,
      robots: data.robots
    };

    currentSimulation = cloneData(runData);
    renderPreview(runData);
    prepareVisualization(runData);
    switchTab("visualizer");
    showMessage(`Loaded run ID ${runId}.`, "success");
  } catch (error) {
    console.error(error);
    showMessage(`Error: ${escapeHtml(error.message)}`, "error");
  }
}

async function deleteRun(runId) {
  clearMessage();

  const ok = confirm(`Are you sure you want to delete run ID ${runId}?`);
  if (!ok) return;

  try {
    const response = await fetch(`${API_BASE}/runs/${runId}`, {
      method: "DELETE"
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Delete failed.");
    }

    showMessage(data.message || `Run ${runId} deleted successfully.`, "success");
    await Promise.all([loadHistory(true), refreshDashboardStats(), populateCompareDropdowns()]);
    renderHistoryList(historyCache);
  } catch (error) {
    console.error(error);
    showMessage(`Error: ${escapeHtml(error.message)}`, "error");
  }
}

/* -----------------------------
   COMPARE RUNS
----------------------------- */
async function populateCompareDropdowns() {
  try {
    if (historyCache.length === 0) {
      const response = await fetch(`${API_BASE}/runs`);
      const data = await response.json();
      if (response.ok) {
        historyCache = Array.isArray(data) ? data : [];
      }
    }

    const options = [`<option value="">Select run...</option>`]
      .concat(
        historyCache.map(
          (run) => `<option value="${run.id}">#${run.id} - ${escapeHtml(run.run_name)}</option>`
        )
      )
      .join("");

    if (compareRunA) compareRunA.innerHTML = options;
    if (compareRunB) compareRunB.innerHTML = options;
  } catch (error) {
    console.error("Failed to populate compare dropdowns:", error);
  }
}

async function getRunDetailCached(runId) {
  const numericId = String(runId);

  if (comparisonRunsCache.has(numericId)) {
    return comparisonRunsCache.get(numericId);
  }

  const response = await fetch(`${API_BASE}/runs/${numericId}`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || `Failed to load run ${numericId}`);
  }

  comparisonRunsCache.set(numericId, data);
  return data;
}

async function compareRuns() {
  clearMessage();

  const runAId = compareRunA?.value;
  const runBId = compareRunB?.value;

  if (!runAId || !runBId) {
    showMessage("Please select both runs to compare.", "error");
    return;
  }

  if (runAId === runBId) {
    showMessage("Please choose two different runs.", "error");
    return;
  }

  try {
    setButtonLoading(
      compareBtn,
      true,
      "Comparing...",
      `<i class="fas fa-scale-balanced"></i> Compare`
    );

    const [runA, runB] = await Promise.all([
      getRunDetailCached(runAId),
      getRunDetailCached(runBId)
    ]);

    const betterMakespan =
      runA.makespan < runB.makespan ? "a" :
      runB.makespan < runA.makespan ? "b" : null;

    const betterRobots =
      runA.total_robots > runB.total_robots ? "a" :
      runB.total_robots > runA.total_robots ? "b" : null;

    if (compareResult) {
      compareResult.innerHTML = `
        <div class="run-comparison-card">
          <h3>Run A: ${escapeHtml(runA.run_name)}</h3>
          <div class="comparison-metrics">
            <div class="metric-row ${betterMakespan === "a" ? "better" : ""}">
              <span>Makespan</span>
              <strong>${runA.makespan}</strong>
            </div>
            <div class="metric-row ${betterRobots === "a" ? "better" : ""}">
              <span>Total Robots</span>
              <strong>${runA.total_robots}</strong>
            </div>
            <div class="metric-row">
              <span>Created</span>
              <strong>${new Date(runA.created_at).toLocaleString()}</strong>
            </div>
          </div>
        </div>

        <div class="run-comparison-card">
          <h3>Run B: ${escapeHtml(runB.run_name)}</h3>
          <div class="comparison-metrics">
            <div class="metric-row ${betterMakespan === "b" ? "better" : ""}">
              <span>Makespan</span>
              <strong>${runB.makespan}</strong>
            </div>
            <div class="metric-row ${betterRobots === "b" ? "better" : ""}">
              <span>Total Robots</span>
              <strong>${runB.total_robots}</strong>
            </div>
            <div class="metric-row">
              <span>Created</span>
              <strong>${new Date(runB.created_at).toLocaleString()}</strong>
            </div>
          </div>
        </div>
      `;
    }

    showMessage("Run comparison completed.", "success");
  } catch (error) {
    console.error(error);
    showMessage(`Error: ${escapeHtml(error.message)}`, "error");
  } finally {
    setButtonLoading(
      compareBtn,
      false,
      "Comparing...",
      `<i class="fas fa-scale-balanced"></i> Compare`
    );
  }
}

/* -----------------------------
   EXPORT
----------------------------- */
function exportCurrentSimulation() {
  if (!currentSimulation) {
    showMessage("Run a simulation first before exporting.", "error");
    return;
  }

  const blob = new Blob([JSON.stringify(currentSimulation, null, 2)], {
    type: "application/json"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const fileName = `${(currentSimulation.run_name || "simulation").replace(/[^\w\-]+/g, "_")}.json`;

  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);

  showMessage("Simulation exported successfully.", "success");
}

/* -----------------------------
   STATS
----------------------------- */
function updateStatsPreviewOnly() {
  if (totalRobotsEl) totalRobotsEl.textContent = robots.length;
}

function updateDashboardStatsFromHistory() {
  if (!Array.isArray(historyCache)) return;

  const totalSimulations = historyCache.length;
  const totalRobots = historyCache.reduce((sum, run) => sum + safeNumber(run.total_robots), 0);
  const avgMakespan = totalSimulations > 0
    ? (historyCache.reduce((sum, run) => sum + safeNumber(run.makespan), 0) / totalSimulations).toFixed(2)
    : "0";

  if (totalSimulationsEl) totalSimulationsEl.textContent = totalSimulations;
  if (totalRobotsEl) totalRobotsEl.textContent = totalRobots;
  if (avgMakespanEl) avgMakespanEl.textContent = avgMakespan;
}

async function refreshDashboardStats() {
  try {
    const response = await fetch(`${API_BASE}/runs`);
    const data = await response.json();
    if (response.ok) {
      historyCache = Array.isArray(data) ? data : [];
      updateDashboardStatsFromHistory();
    }
  } catch (error) {
    console.error("Failed to refresh stats:", error);
  }
}

/* -----------------------------
   EVENTS
----------------------------- */
if (addRobotBtn) addRobotBtn.addEventListener("click", addRobot);
if (addBatchBtn) addBatchBtn.addEventListener("click", addBatchRobots);
if (simulateBtn) simulateBtn.addEventListener("click", runSimulation);
if (clearBtn) clearBtn.addEventListener("click", clearAll);
if (exportBtn) exportBtn.addEventListener("click", exportCurrentSimulation);

if (playAnimationBtn) playAnimationBtn.addEventListener("click", playAnimation);
if (pauseAnimationBtn) pauseAnimationBtn.addEventListener("click", pauseAnimation);
if (stopAnimationBtn) stopAnimationBtn.addEventListener("click", resetAnimation);
if (stepBackBtn) stepBackBtn.addEventListener("click", stepBackward);
if (stepForwardBtn) stepForwardBtn.addEventListener("click", stepForward);

if (timeScrubber) {
  timeScrubber.addEventListener("input", (e) => {
    if (!currentSimulation) return;
    stopAnimation();
    currentTime = safeNumber(e.target.value, 0);
    drawGrid(currentSimulation, currentTime);
  });
}

if (searchRunBtn) searchRunBtn.addEventListener("click", searchRuns);
if (loadHistoryBtn) loadHistoryBtn.addEventListener("click", () => loadHistory(false));
if (compareBtn) compareBtn.addEventListener("click", compareRuns);

if (robotYInput) {
  robotYInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addRobot();
  });
}

if (batchRobotsInput) {
  batchRobotsInput.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "Enter") addBatchRobots();
  });
}

if (searchRunInput) {
  searchRunInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") searchRuns();
  });
}

/* -----------------------------
   INIT
----------------------------- */
async function initApp() {
  renderRobotList();
  clearPreview();
  clearGrid();
  clearMessage();
  updateStatsPreviewOnly();

  if (timeLabel) timeLabel.textContent = "Time: 0";
  if (maxTimeLabel) maxTimeLabel.textContent = "/ 0";

  await Promise.all([
    refreshDashboardStats(),
    loadHistory(true),
    populateCompareDropdowns()
  ]);
}

window.removeRobot = removeRobot;
window.loadRunDetails = loadRunDetails;
window.deleteRun = deleteRun;

initApp();