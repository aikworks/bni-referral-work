import { firstQuestion, formatResult, formatSpeech, formatWeeklyLine, hints, isPattern, stages } from "./pilot.mjs";
import { apiOrigin } from "./config.mjs";

const byId = (id) => document.getElementById(id);
const messages = byId("messages");
const steps = byId("steps");
const composer = byId("composer");
const answer = byId("answer");
const status = byId("status");
const resultPanel = byId("result");
const restart = byId("restart");
const send = byId("send");
const fallback = byId("copy-fallback");
const serviceStatus = byId("service-status");
const tabButtons = [...document.querySelectorAll('[role="tab"]')];
const isLocal = ["127.0.0.1", "localhost"].includes(location.hostname);
const invite = new URLSearchParams(location.hash.slice(1)).get("access");
let conversation = [];
let result = null;
let available = false;
let busy = false;

function requestApi(path, body) {
  const headers = body ? { "Content-Type": "application/json", "X-BNI-Pilot": "1" } : {};
  if (invite && apiOrigin) headers.Authorization = `Bearer ${invite}`;
  return fetch(`${isLocal ? "" : apiOrigin}/api/${path}`, {
    method: body ? "POST" : "GET",
    headers,
    body: body ? JSON.stringify(body) : undefined,
    referrerPolicy: "no-referrer",
  });
}

function selectTab(active, moveFocus = false) {
  for (const tab of tabButtons) {
    const selected = tab === active;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    byId(tab.getAttribute("aria-controls")).hidden = !selected;
  }
  if (moveFocus) active.focus();
}

for (const [index, tab] of tabButtons.entries()) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const next = { ArrowRight: (index + 1) % tabButtons.length, ArrowLeft: (index + tabButtons.length - 1) % tabButtons.length, Home: 0, End: tabButtons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabButtons[next], true);
  });
}

function addMessage(role, content) {
  const message = document.createElement("p");
  message.className = `message ${role}`;
  message.textContent = content;
  messages.append(message);
  messages.scrollTop = messages.scrollHeight;
}

function render() {
  const phase = (conversation.length - 1) / 2;
  steps.replaceChildren(...stages.map((label, index) => {
    const step = document.createElement("li");
    step.textContent = label;
    if (index === phase) step.setAttribute("aria-current", "step");
    return step;
  }));
  byId("chat-title").textContent = phase === 0 ? "対話を始める" : "紹介につながる相手を考える";
  byId("hint").textContent = hints[phase] ?? "";
  composer.hidden = Boolean(result);
  resultPanel.hidden = !result;
  restart.hidden = phase === 0;
  restart.disabled = busy;
  answer.disabled = send.disabled = busy || !available;
  updateWork();
}

function reset() {
  conversation = [{ role: "assistant", content: firstQuestion }];
  result = null;
  messages.replaceChildren();
  answer.value = "";
  status.textContent = "";
  fallback.value = "";
  fallback.hidden = true;
  addMessage("assistant", firstQuestion);
  render();
}

composer.addEventListener("submit", async (event) => {
  event.preventDefault();
  const content = answer.value.trim();
  if (!content || busy || !available) return;
  const user = { role: "user", content };
  busy = true;
  render();
  status.textContent = "回答を考えています…";
  try {
    const response = await requestApi("turn", { messages: [...conversation, user] });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    conversation.push(user, { role: "assistant", content: data.message });
    addMessage("user", content);
    addMessage("assistant", data.message);
    if (data.result) {
      result = data.result;
      byId("egg").textContent = result.egg;
      byId("goose").textContent = result.goose;
      byId("goose-label").textContent = result.gooseStatus === "hypothesis" ? "金のガチョウ（仮説）" : "金のガチョウ";
    }
    answer.value = "";
    status.textContent = "";
  } catch (error) {
    status.textContent = error.message || "接続できませんでした。入力を残しています。もう一度お試しください。";
  } finally {
    busy = false;
    render();
    if (byId("tab-interview").getAttribute("aria-selected") === "true") (result ? byId("to-speech") : answer).focus();
  }
});

const speechForm = byId("speech-form");
const referralForm = byId("referral-form");
const speechFields = {
  opening: byId("speech-opening"),
  introduction: byId("speech-intro"),
  closing: byId("speech-closing"),
};
const workStorageKey = "bni-referral-work-v2";
const speechInput = byId("speech-input");
const weeklyLine = byId("referral-line");
const weeklyOutput = byId("referral-output");
const patternList = byId("pattern-list");
const saveStatus = byId("referral-actions-status");
let patterns = [];
let selected = -1;
let savedWork = null;

function readSpeech() {
  return Object.fromEntries(Object.entries(speechFields).map(([key, field]) => [key, field.value]));
}

function writeSpeech(speech) {
  for (const [key, field] of Object.entries(speechFields)) field.value = speech[key];
}

function hasSpeech(speech = readSpeech()) {
  return Boolean(speech) && Object.entries(speechFields).every(([key, field]) => {
    const value = speech[key];
    return typeof value === "string" && value.trim() && value.length <= field.maxLength;
  }) && !/[\r\n]/u.test(speech.introduction);
}

function updateWeekly() {
  weeklyOutput.value = selected >= 0 && hasSpeech() && weeklyLine.value.trim() && !/[\r\n]/u.test(weeklyLine.value)
    ? formatSpeech(readSpeech(), weeklyLine.value)
    : "";
  byId("copy-weekly").disabled = !weeklyOutput.value;
}

function updateWork() {
  const hasBase = hasSpeech();
  const speechPending = speechForm.dataset.pending === "true";
  const patternsPending = referralForm.dataset.pending === "true";
  byId("speech-note").hidden = !result;
  byId("speech-note").textContent = result ? "対話で作った「金の卵」と「金のガチョウ」のメモを使います。" : "";
  speechForm.querySelector('button[type="submit"]').disabled = !available || speechPending || !(result || speechInput.value.trim());
  referralForm.querySelector('button[type="submit"]').disabled = !available || patternsPending || patterns.length >= 24;
  byId("referral-required").hidden = hasBase;
  byId("referral-work").hidden = !hasBase;
  byId("to-referral").disabled = !hasBase;
  byId("copy-base").disabled = !hasBase;
  byId("save-work").disabled = !hasBase;
  byId("load-work").hidden = !savedWork;
  byId("load-work").disabled = speechPending || patternsPending;
  byId("pattern-output").hidden = !patterns.length;
  weeklyLine.disabled = selected < 0;
  updateWeekly();
}

function renderPatterns() {
  patternList.replaceChildren(...patterns.map((pattern, index) => {
    const label = document.createElement("label");
    label.className = "pattern";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "referral-pattern";
    radio.checked = index === selected;
    const content = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = pattern.title;
    const cue = document.createElement("span");
    cue.textContent = `${pattern.person}　「${pattern.cue}」`;
    content.append(title, cue);
    label.append(radio, content);
    radio.addEventListener("change", () => {
      selected = index;
      weeklyLine.value = formatWeeklyLine(pattern);
      updateWork();
    });
    return label;
  }));
}

async function generate(form, payload, receive) {
  if (!available || form.dataset.pending === "true") return;
  const info = form.querySelector(".work-status");
  form.dataset.pending = "true";
  info.textContent = "考えています…";
  updateWork();
  try {
    const response = await requestApi("turn", payload);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    info.textContent = receive(data);
  } catch (error) {
    info.textContent = error.message || "回答を取得できませんでした。もう一度お試しください。";
  } finally {
    form.dataset.pending = "false";
    updateWork();
  }
}

speechForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!result && !speechInput.value.trim()) return;
  const priorSpeech = JSON.stringify(readSpeech());
  if (Object.values(readSpeech()).some(Boolean) && !confirm("現在の基本原稿を新しく作り直しますか？")) return;
  generate(speechForm, {
    feature: "baseSpeech",
    input: speechInput.value.trim() || "対話の紹介メモを基に、基本原稿を作ってください。",
    notes: result ? formatResult(result) : "",
  }, ({ speech }) => {
    if (!hasSpeech(speech)) throw new Error("原稿を取得できませんでした。もう一度お試しください。");
    if (priorSpeech !== JSON.stringify(readSpeech())) return "編集中の原稿を保持しました。";
    writeSpeech(speech);
    return "基本原稿を作りました。下の欄で内容を整えられます。";
  });
});

referralForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!hasSpeech() || patterns.length >= 24) return;
  const base = formatSpeech(readSpeech());
  const existing = patterns.map(({ title, cue }) => `${title}「${cue}」`).join("、");
  const notes = [base.slice(0, 600), result ? formatResult(result).slice(0, 170) : "",
    existing ? `既出の場面と発言　${existing.slice(0, 190)}` : ""].filter(Boolean).join("\n\n");
  generate(referralForm, {
    feature: "referralPatterns",
    input: byId("referral-input").value.trim() || "今後使える、互いに異なる紹介パターンを作ってください。",
    notes,
  }, (data) => {
    if (base !== formatSpeech(readSpeech())) return "基本原稿が変わったため、もう一度お試しください。";
    if (!Array.isArray(data.patterns) || !data.patterns.every(isPattern)) throw new Error("パターンを取得できませんでした。");
    const previousCount = patterns.length;
    const existingCues = new Set(patterns.map(({ cue }) => cue));
    patterns.push(...data.patterns.filter(({ cue }) => !existingCues.has(cue)).slice(0, 24 - previousCount));
    renderPatterns();
    return patterns.length > previousCount ? "使いたいパターンを選べます。" : "新しい場面を入力して、もう一度お試しください。";
  });
});

async function copyText(text, info, field) {
  try {
    await navigator.clipboard.writeText(text);
    info.textContent = "原稿をコピーしました。";
  } catch {
    field.hidden = false;
    if (field.value !== text) field.value = text;
    field.focus();
    field.select();
    info.textContent = "原稿を選択しました。端末のコピー操作を使ってください。";
  }
}

for (const field of [...Object.values(speechFields), speechInput, weeklyLine]) field.addEventListener("input", updateWork);
byId("to-speech").addEventListener("click", () => selectTab(byId("tab-speech"), true));
byId("back-to-speech").addEventListener("click", () => selectTab(byId("tab-speech"), true));
byId("to-referral").addEventListener("click", () => selectTab(byId("tab-referral"), true));
byId("copy-base").addEventListener("click", () => copyText(formatSpeech(readSpeech()), byId("speech-actions-status"), byId("speech-copy-fallback")));
byId("copy-weekly").addEventListener("click", () => copyText(weeklyOutput.value, saveStatus, weeklyOutput));
byId("save-work").addEventListener("click", () => {
  if (!hasSpeech()) return;
  const work = { speech: readSpeech(), patterns };
  try {
    localStorage.setItem(workStorageKey, JSON.stringify(work));
    savedWork = { ...work, patterns: [...patterns] };
    saveStatus.textContent = "基本原稿とパターンを保存しました。";
    updateWork();
  } catch {
    saveStatus.textContent = "このブラウザでは保存できませんでした。";
  }
});

byId("load-work").addEventListener("click", () => {
  if ((patterns.length || Object.values(readSpeech()).some(Boolean)) &&
      !confirm("編集中の原稿とパターンを、保存済みの内容に戻しますか？")) return;
  writeSpeech(savedWork.speech);
  patterns = [...savedWork.patterns];
  selected = -1;
  weeklyLine.value = "";
  renderPatterns();
  updateWork();
  saveStatus.textContent = "保存した原稿とパターンを開きました。";
});

try {
  const saved = JSON.parse(localStorage.getItem(workStorageKey));
  if (saved?.speech && hasSpeech(saved.speech) && Array.isArray(saved.patterns) &&
      saved.patterns.length <= 24 && saved.patterns.every(isPattern)) savedWork = saved;
} catch {
  // Storage can be unavailable without affecting the current session.
}

restart.addEventListener("click", () => {
  if (confirm("この対話を最初からやり直しますか？")) {
    reset();
    answer.focus();
  }
});
byId("copy").addEventListener("click", async () => {
  const note = formatResult(result);
  try {
    await navigator.clipboard.writeText(note);
    status.textContent = "紹介メモをコピーしました。";
  } catch {
    fallback.hidden = false;
    fallback.value = note;
    fallback.focus();
    fallback.select();
    status.textContent = "紹介メモを選択しました。端末のコピー操作を使ってください。";
  }
});

reset();
try {
  if (isLocal || (apiOrigin && invite)) {
    const response = await requestApi("health");
    available = response.ok;
  }
} catch {
  available = false;
}
render();
if (!available) {
  serviceStatus.hidden = false;
  serviceStatus.textContent = apiOrigin && !isLocal && !invite
    ? "案内された参加用リンクから開いてください。"
    : "対話と文章作成の接続を利用できません。";
}
