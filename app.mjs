import { firstQuestion, formatResult, hints, stages } from "./pilot.mjs";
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
const workForms = [byId("referral-form"), byId("speech-form")];
const isLocal = ["127.0.0.1", "localhost"].includes(location.hostname);
const invite = new URLSearchParams(location.hash.slice(1)).get("access");
let referralReference = "";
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

function updateWorkToggles() {
  for (const form of workForms) {
    form.querySelector('input[type="checkbox"]').disabled = !result;
    if (form.dataset.pending !== "true") form.querySelector('[type="submit"]').disabled = !available;
  }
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
  updateWorkToggles();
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
    (result ? byId("copy") : answer).focus();
  }
});

for (const form of workForms) {
  const feature = form.id.split("-")[0];
  const field = byId(`${feature}-input`);
  const output = byId(`${feature}-output`);
  const submit = form.querySelector('[type="submit"]');
  const formStatus = form.querySelector(".work-status");
  const includeNote = form.querySelector('input[type="checkbox"]');
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = field.value.trim();
    if (!input || !available || form.dataset.pending === "true") return;
    form.dataset.pending = "true";
    submit.disabled = true;
    formStatus.textContent = "文章を考えています…";
    const parts = [result && includeNote.checked ? formatResult(result) : ""];
    if (feature === "speech" && referralReference) parts.push(referralReference);
    try {
      const response = await requestApi("turn", { feature, input, notes: parts.filter(Boolean).join("\n\n").slice(0, 1000) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      output.value = data.message;
      output.closest(".work-output").hidden = false;
      formStatus.textContent = "";
    } catch (error) {
      formStatus.textContent = error.message || "回答を取得できませんでした。もう一度お試しください。";
    } finally {
      form.dataset.pending = "false";
      submit.disabled = !available;
    }
  });
  output.closest(".work-output").querySelector("[data-copy]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(output.value);
      formStatus.textContent = "コピーしました。";
    } catch {
      output.focus();
      output.select();
      formStatus.textContent = "文章を選択しました。端末のコピー操作を使ってください。";
    }
  });
}

byId("use-referral").addEventListener("click", () => {
  referralReference = byId("referral-output").value;
  const reference = byId("referral-reference");
  reference.textContent = `今週の紹介の候補\n${referralReference}`;
  reference.hidden = false;
  selectTab(byId("tab-speech"));
  byId("speech-input").focus();
});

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
