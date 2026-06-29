const form = document.querySelector("#study-form");
const recordList = document.querySelector("#record-list");
const emptyMessage = document.querySelector("#empty-message");
const recordCount = document.querySelector("#record-count");
const dateInput = document.querySelector("#date");
const minutesInput = document.querySelector("#minutes");
const weeklyMinutes = document.querySelector("#weekly-minutes");
const weeklyDays = document.querySelector("#weekly-days");
const weeklyUnderstanding = document.querySelector("#weekly-understanding");
const weeklyTopic = document.querySelector("#weekly-topic");
const weeklyDetail = document.querySelector("#weekly-detail");
const monthlyLabel = document.querySelector("#monthly-label");
const monthlyMinutes = document.querySelector("#monthly-minutes");
const monthlyDays = document.querySelector("#monthly-days");
const monthlyUnderstanding = document.querySelector("#monthly-understanding");
const monthlyTopic = document.querySelector("#monthly-topic");
const monthlyDetail = document.querySelector("#monthly-detail");
const monthlyChart = document.querySelector("#monthly-chart");
const reflectionButton = document.querySelector("#reflection-button");
const reflectionOutput = document.querySelector("#reflection-output");
const aiPrompt = document.querySelector("#ai-prompt");
const aiStatus = document.querySelector("#ai-status");
const tabButtons = document.querySelectorAll(".tab-button");
const tabPanels = document.querySelectorAll(".tab-panel");
const timerDisplay = document.querySelector("#timer-display");
const timerStatus = document.querySelector("#timer-status");
const timerStartButton = document.querySelector("#timer-start");
const timerPauseButton = document.querySelector("#timer-pause");
const timerResetButton = document.querySelector("#timer-reset");
const timerApplyButton = document.querySelector("#timer-apply");
const timerHelp = document.querySelector("#timer-help");
const storageKey = "study-records";

dateInput.value = getTodayInputValue();

let records = loadRecords();
let timerStartedAt = null;
let timerElapsedSeconds = 0;
let timerIntervalId = null;
renderRecords();
renderTimer();

tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    switchTab(button.dataset.tab);
  });
});

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const formData = new FormData(form);
  const record = {
    id: crypto.randomUUID(),
    date: formData.get("date"),
    topic: formData.get("topic").trim(),
    minutes: Number(formData.get("minutes")),
    understanding: Number(formData.get("understanding")),
    note: formData.get("note").trim(),
  };

  records.unshift(record);
  saveRecords(records);
  renderRecords();
  form.reset();
  dateInput.value = getTodayInputValue();
});

timerStartButton.addEventListener("click", startTimer);
timerPauseButton.addEventListener("click", pauseTimer);
timerResetButton.addEventListener("click", resetTimer);
timerApplyButton.addEventListener("click", applyTimerToMinutes);

reflectionButton.addEventListener("click", async () => {
  const weeklyRecords = getWeeklyRecords();
  const prompt = createGeminiPrompt(weeklyRecords);

  aiPrompt.textContent = prompt;

  if (weeklyRecords.length === 0) {
    renderReflection(weeklyRecords);
    return;
  }

  reflectionButton.disabled = true;
  reflectionButton.textContent = "振り返りを作成中...";

  try {
    const geminiText = await requestGeminiReflection(prompt);
    renderGeminiReflection(geminiText);
    aiStatus.textContent = "現在：Gemini APIで作成しました";
  } catch (error) {
    console.info("Gemini APIを使えないため、無料版の振り返りを表示します。", error);
    renderReflection(weeklyRecords);
    aiStatus.textContent = `現在：無料のAI風振り返りモード（理由：${error.message}）`;
  } finally {
    reflectionButton.disabled = false;
    reflectionButton.textContent = "週次振り返りを作成する";
  }
});

function renderRecords() {
  recordList.innerHTML = "";

  records.forEach(addRecordToPage);
  emptyMessage.hidden = records.length > 0;
  recordCount.textContent = `${records.length}件`;
  renderWeeklySummary();
  renderMonthlyReport();
}

function switchTab(tabName) {
  tabButtons.forEach((button) => {
    const isActive = button.dataset.tab === tabName;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  tabPanels.forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });
}

function startTimer() {
  if (timerIntervalId) {
    return;
  }

  timerStartedAt = Date.now();
  timerIntervalId = setInterval(updateRunningTimer, 1000);
  timerHelp.textContent = "計測中です。休憩するときは「一時停止」を押してください。";
  renderTimer();
}

function pauseTimer() {
  if (!timerIntervalId) {
    return;
  }

  timerElapsedSeconds = getCurrentTimerSeconds();
  clearInterval(timerIntervalId);
  timerIntervalId = null;
  timerStartedAt = null;
  timerHelp.textContent =
    "一時停止中です。続ける場合は「開始」、記録に使う場合は「学習時間に反映」を押してください。";
  renderTimer();
}

function resetTimer() {
  clearInterval(timerIntervalId);
  timerIntervalId = null;
  timerStartedAt = null;
  timerElapsedSeconds = 0;
  timerHelp.textContent =
    "計測後に「学習時間に反映」を押すと、下の学習時間欄へ分単位で入ります。";
  renderTimer();
}

function applyTimerToMinutes() {
  const seconds = getCurrentTimerSeconds();

  if (seconds <= 0) {
    timerHelp.textContent = "まだ計測時間がありません。まずはタイマーを開始してください。";
    return;
  }

  const minutes = Math.max(Math.ceil(seconds / 60), 1);
  minutesInput.value = minutes;
  timerHelp.textContent = `${formatTimer(seconds)} を ${minutes}分として学習時間に反映しました。`;
}

function updateRunningTimer() {
  renderTimer();
}

function renderTimer() {
  const seconds = getCurrentTimerSeconds();
  timerDisplay.textContent = formatTimer(seconds);

  const isRunning = Boolean(timerIntervalId);
  timerStatus.textContent = isRunning ? "計測中" : "停止中";
  timerStatus.classList.toggle("running", isRunning);
  timerStartButton.disabled = isRunning;
  timerPauseButton.disabled = !isRunning;
  timerApplyButton.disabled = seconds <= 0;
}

function getCurrentTimerSeconds() {
  if (!timerStartedAt) {
    return timerElapsedSeconds;
  }

  return timerElapsedSeconds + Math.floor((Date.now() - timerStartedAt) / 1000);
}

function formatTimer(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function addRecordToPage(record) {
  const item = document.createElement("li");
  item.className = "record-item";

  const title = document.createElement("strong");
  title.textContent = `${record.date}：${record.topic}`;

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "delete-button";
  deleteButton.textContent = "削除";
  deleteButton.addEventListener("click", () => deleteRecord(record.id));

  const details = document.createElement("p");
  details.textContent = `${record.minutes}分・理解度 ${record.understanding}/5`;

  item.append(title, deleteButton, details);

  if (record.note) {
    const note = document.createElement("p");
    note.textContent = `メモ：${record.note}`;
    item.append(note);
  }

  recordList.append(item);
}

function loadRecords() {
  const savedRecords = localStorage.getItem(storageKey);

  if (!savedRecords) {
    return [];
  }

  try {
    const parsedRecords = JSON.parse(savedRecords);

    return parsedRecords.map((record) => ({
      ...record,
      id: record.id ?? crypto.randomUUID(),
      minutes: Number(record.minutes),
      understanding: Number(record.understanding),
    }));
  } catch {
    return [];
  }
}

function saveRecords(recordsToSave) {
  localStorage.setItem(storageKey, JSON.stringify(recordsToSave));
}

function deleteRecord(id) {
  records = records.filter((record) => record.id !== id);
  saveRecords(records);
  renderRecords();
}

function renderWeeklySummary() {
  const weeklyRecords = getWeeklyRecords();
  const totalMinutes = weeklyRecords.reduce(
    (total, record) => total + record.minutes,
    0,
  );

  weeklyMinutes.textContent = totalMinutes;

  if (weeklyRecords.length === 0) {
    weeklyDays.textContent = "0";
    weeklyUnderstanding.textContent = "-";
    weeklyTopic.textContent = "よく学んだテーマ：直近7日間の記録はまだありません。";
    weeklyDetail.textContent = "記録を追加すると、ここに週次集計が表示されます。";
    return;
  }

  const studyDays = new Set(weeklyRecords.map((record) => record.date));
  const averageUnderstanding =
    weeklyRecords.reduce(
      (total, record) => total + record.understanding,
      0,
    ) / weeklyRecords.length;
  const mostStudiedTopic = findMostStudiedTopic(weeklyRecords);

  weeklyDays.textContent = studyDays.size;
  weeklyUnderstanding.textContent = averageUnderstanding.toFixed(1);
  weeklyTopic.textContent = `よく学んだテーマ：${mostStudiedTopic}`;
  weeklyDetail.textContent = `${weeklyRecords.length}件の記録をもとに、直近7日間の学習を集計しています。`;
}

function renderMonthlyReport() {
  const monthlyRecords = getMonthlyRecords();
  const today = new Date();
  const monthText = `${today.getFullYear()}年${today.getMonth() + 1}月`;
  const totalMinutes = monthlyRecords.reduce(
    (total, record) => total + record.minutes,
    0,
  );

  monthlyLabel.textContent = monthText;
  monthlyMinutes.textContent = totalMinutes;

  if (monthlyRecords.length === 0) {
    monthlyDays.textContent = "0";
    monthlyUnderstanding.textContent = "-";
    monthlyTopic.textContent = "今月よく学んだテーマ：今月の記録はまだありません。";
    monthlyDetail.textContent =
      "学習記録を追加すると、月間レポートとグラフが表示されます。";
    renderMonthlyChart(monthlyRecords);
    return;
  }

  const studyDays = new Set(monthlyRecords.map((record) => record.date));
  const averageUnderstanding =
    monthlyRecords.reduce(
      (total, record) => total + record.understanding,
      0,
    ) / monthlyRecords.length;
  const mostStudiedTopic = findMostStudiedTopic(monthlyRecords);

  monthlyDays.textContent = studyDays.size;
  monthlyUnderstanding.textContent = averageUnderstanding.toFixed(1);
  monthlyTopic.textContent = `今月よく学んだテーマ：${mostStudiedTopic}`;
  monthlyDetail.textContent = `${monthlyRecords.length}件の記録をもとに、${monthText}の学習状況を集計しています。`;
  renderMonthlyChart(monthlyRecords);
}

function renderMonthlyChart(monthlyRecords) {
  monthlyChart.innerHTML = "";

  if (monthlyRecords.length === 0) {
    const emptyChartMessage = document.createElement("p");
    emptyChartMessage.className = "chart-empty";
    emptyChartMessage.textContent =
      "今月の記録がまだないため、グラフは表示されません。";
    monthlyChart.append(emptyChartMessage);
    return;
  }

  const minutesByDate = createMonthlyMinutesByDate(monthlyRecords);
  const maxMinutes = Math.max(...Object.values(minutesByDate), 1);

  Object.entries(minutesByDate).forEach(([date, minutes]) => {
    const day = Number(date.split("-")[2]);
    const barItem = document.createElement("div");
    barItem.className = "bar-item";

    const bar = document.createElement("div");
    bar.className = "bar";
    bar.style.height = `${Math.max((minutes / maxMinutes) * 150, minutes > 0 ? 8 : 0)}px`;
    bar.title = `${date}：${minutes}分`;

    const value = document.createElement("span");
    value.className = "bar-value";
    value.textContent = minutes > 0 ? minutes : "";

    const label = document.createElement("span");
    label.className = "bar-label";
    label.textContent = day;

    barItem.append(value, bar, label);
    monthlyChart.append(barItem);
  });
}

function renderReflection(weeklyRecords) {
  reflectionOutput.innerHTML = "";

  if (weeklyRecords.length === 0) {
    reflectionOutput.textContent =
      "直近7日間の記録がまだありません。まずは1件、学習記録を追加してみましょう。";
    return;
  }

  const summary = createWeeklySummary(weeklyRecords);
  const title = document.createElement("h3");
  title.textContent = "今週の振り返り";

  const overview = document.createElement("p");
  overview.textContent = `今週は${summary.studyDays}日学習し、合計${summary.totalMinutes}分取り組めています。特に「${summary.mostStudiedTopic}」に時間を使えているので、学習の軸が見えてきています。`;

  const goodPoint = document.createElement("p");
  goodPoint.textContent = createGoodPointMessage(summary);

  const nextActionTitle = document.createElement("h3");
  nextActionTitle.textContent = "来週のおすすめ";

  const nextActions = document.createElement("ul");
  createNextActions(summary).forEach((action) => {
    const item = document.createElement("li");
    item.textContent = action;
    nextActions.append(item);
  });

  reflectionOutput.append(title, overview, goodPoint, nextActionTitle, nextActions);
}

function renderGeminiReflection(text) {
  reflectionOutput.innerHTML = "";

  const title = document.createElement("h3");
  title.textContent = "Geminiによる今週の振り返り";

  const formattedContent = formatGeminiText(text);

  reflectionOutput.append(title, formattedContent);
}

async function requestGeminiReflection(prompt) {
  const response = await fetch("/api/reflection", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prompt }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    const message =
      errorData?.message ??
      errorData?.detail ??
      errorData?.error ??
      "Gemini APIの呼び出しに失敗しました。";
    throw new Error(message);
  }

  const data = await response.json();
  return data.text;
}

function createWeeklySummary(weeklyRecords) {
  const totalMinutes = weeklyRecords.reduce(
    (total, record) => total + record.minutes,
    0,
  );
  const studyDays = new Set(weeklyRecords.map((record) => record.date)).size;
  const averageUnderstanding =
    weeklyRecords.reduce(
      (total, record) => total + record.understanding,
      0,
    ) / weeklyRecords.length;
  const mostStudiedTopic = findMostStudiedTopic(weeklyRecords);
  const lowUnderstandingRecords = weeklyRecords.filter(
    (record) => record.understanding <= 2,
  );

  return {
    totalMinutes,
    studyDays,
    averageUnderstanding,
    mostStudiedTopic,
    lowUnderstandingRecords,
  };
}

function createGoodPointMessage(summary) {
  if (summary.averageUnderstanding >= 4) {
    return "理解度が高めに安定しています。次は、学んだ内容を小さなサンプルアプリや説明メモにしてみると、知識がさらに定着しそうです。";
  }

  if (summary.averageUnderstanding >= 3) {
    return "理解度はおおむね良い状態です。分かった部分と少し曖昧な部分を分けてメモできると、次の学習がかなり進めやすくなります。";
  }

  return "難しい内容に取り組めています。今は理解度を急に上げようとするより、短い復習を重ねて「前より少し分かる」を増やすのが良さそうです。";
}

function createNextActions(summary) {
  const actions = [
    `「${summary.mostStudiedTopic}」について、10〜15分で復習する時間を作る`,
    "学んだ内容を1つだけ自分の言葉で説明するメモを書く",
  ];

  if (summary.studyDays <= 2) {
    actions.push("来週は短くてもよいので、学習する日を1日増やしてみる");
  } else {
    actions.push("今の学習ペースを保ちつつ、最後に小さなアウトプットを1つ作る");
  }

  if (summary.lowUnderstandingRecords.length > 0) {
    actions.push("理解度が低かったテーマを1つ選び、もう一度だけ復習する");
  }

  return actions;
}

function createGeminiPrompt(weeklyRecords) {
  if (weeklyRecords.length === 0) {
    return "学習記録がまだありません。";
  }

  const recordsText = weeklyRecords
    .map(
      (record) =>
        `- ${record.date} / ${record.topic} / ${record.minutes}分 / 理解度${record.understanding}/5 / メモ：${record.note || "なし"}`,
    )
    .join("\n");

  return `あなたは初心者エンジニアの学習を支えるメンターです。
以下の学習記録をもとに、週次振り返りを日本語で作成してください。

条件：
- 次の4つの見出しを必ず使う：「今週のまとめ」「良かった点」「課題」「来週のアクション」
- 「来週のアクション」は3つの番号付きリストにする
- 優しく、前向きな文章
- Markdownの太字記法（**）は使わない
- 450文字以内

学習記録：
${recordsText}`;
}

function formatGeminiText(text) {
  const wrapper = document.createElement("div");
  wrapper.className = "gemini-formatted";

  const normalizedText = text
    .replace(/\*\*/g, "")
    .replace(/【([^】]+)】/g, "\n$1\n")
    .replace(/(今週のまとめ|良かった点|課題|来週のアクション)[:：]/g, "\n$1\n")
    .replace(/(\d+)\.\s*/g, "\n$1. ")
    .trim();

  const lines = normalizedText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  let currentList = null;

  lines.forEach((line) => {
    const heading = line.match(/^(今週のまとめ|良かった点|課題|来週のアクション)$/);
    const listItem = line.match(/^\d+\.\s*(.+)$/);

    if (heading) {
      currentList = null;
      const headingElement = document.createElement("h4");
      headingElement.textContent = heading[1];
      wrapper.append(headingElement);
      return;
    }

    if (listItem) {
      if (!currentList) {
        currentList = document.createElement("ol");
        wrapper.append(currentList);
      }

      const item = document.createElement("li");
      item.textContent = listItem[1];
      currentList.append(item);
      return;
    }

    currentList = null;
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    wrapper.append(paragraph);
  });

  return wrapper;
}

function getWeeklyRecords() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const startDate = new Date(today);
  startDate.setDate(today.getDate() - 6);

  return records.filter((record) => {
    const recordDate = dateFromInputValue(record.date);
    return recordDate >= startDate && recordDate <= today;
  });
}

function getMonthlyRecords() {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();

  return records.filter((record) => {
    const recordDate = dateFromInputValue(record.date);
    return (
      recordDate.getFullYear() === currentYear &&
      recordDate.getMonth() === currentMonth
    );
  });
}

function createMonthlyMinutesByDate(monthlyRecords) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const minutesByDate = {};

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = formatDateInputValue(year, month, day);
    minutesByDate[date] = 0;
  }

  monthlyRecords.forEach((record) => {
    minutesByDate[record.date] += record.minutes;
  });

  return minutesByDate;
}

function dateFromInputValue(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function findMostStudiedTopic(weeklyRecords) {
  const minutesByTopic = {};

  weeklyRecords.forEach((record) => {
    const currentMinutes = minutesByTopic[record.topic] ?? 0;
    minutesByTopic[record.topic] = currentMinutes + record.minutes;
  });

  return Object.entries(minutesByTopic).sort(
    (first, second) => second[1] - first[1],
  )[0][0];
}

function getTodayInputValue() {
  const today = new Date();
  return formatDateInputValue(today.getFullYear(), today.getMonth(), today.getDate());
}

function formatDateInputValue(year, monthIndex, dayNumber) {
  const month = String(monthIndex + 1).padStart(2, "0");
  const day = String(dayNumber).padStart(2, "0");

  return `${year}-${month}-${day}`;
}
