/* Learning record: kept in this browser and summarized for the tutor only while the student has it on. */
(function (scope, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (scope.document) scope.ECE685Record = api.init(scope.document, scope);
})(typeof window === "undefined" ? globalThis : window, function () {
  "use strict";
  const KEY = "ece685-learning-record-v1";
  // Stored entries may exceed what one request carries; the service enforces the shared limits again.
  const STORED = { notes: 5, questions: 20, missed: 8 };
  const SHARED = { practice: 4, missed: 4, questions: 5 };
  const LENGTH = { note: 200, question: 160, label: 140, answer: 100 };
  const LECTURE = /^(?:COURSE|L\d{2}b?)$/;

  const clip = (value, length) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, length) : "";
  const object = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const time = value => Number.isFinite(value) && value > 0 ? value : 0;

  // Local storage can be edited or damaged, so every read is rebuilt from known fields.
  function clean(value) {
    const source = object(value), practice = {};
    for (const [lecture, entry] of Object.entries(object(source.practice))) {
      if (!LECTURE.test(lecture)) continue;
      const missed = {};
      for (const [key, item] of Object.entries(object(entry?.missed)).slice(0, STORED.missed)) {
        const label = { en: clip(item?.label?.en, LENGTH.label), zh: clip(item?.label?.zh, LENGTH.label) };
        if (!/^[\w-]{1,60}$/.test(key) || !label.en || !label.zh) continue;
        missed[key] = { label, answer: clip(item.answer, LENGTH.answer), times: Math.min(99, Math.max(1, Math.floor(Number(item.times)) || 1)), fixed: item.fixed === true };
      }
      const passed = entry?.passed === true;
      if (passed || Object.keys(missed).length) practice[lecture] = { passed, at: time(entry?.at), missed };
    }
    return {
      enabled: source.enabled === true,
      notes: (Array.isArray(source.notes) ? source.notes : []).map(note => clip(note, LENGTH.note)).filter(Boolean).slice(0, STORED.notes),
      practice,
      questions: (Array.isArray(source.questions) ? source.questions : [])
        .filter(item => LECTURE.test(item?.lecture) && clip(item.text, LENGTH.question))
        .map(item => ({ lecture: item.lecture, text: clip(item.text, LENGTH.question), at: time(item.at) })).slice(-STORED.questions)
    };
  }

  function addPractice(record, detail, now) {
    const next = clean(record);
    if (!next.enabled || !LECTURE.test(detail?.lecture) || !Array.isArray(detail.items)) return next;
    const entry = next.practice[detail.lecture] || { passed: false, at: 0, missed: {} };
    for (const item of detail.items) {
      const previous = entry.missed[item.key];
      if (item.ok) { if (previous) previous.fixed = true; }
      else entry.missed[item.key] = { label: item.label, answer: item.answer, times: (previous?.times || 0) + 1, fixed: false };
    }
    entry.passed = entry.passed || detail.passed === true;
    entry.at = now;
    next.practice[detail.lecture] = entry;
    return clean(next);
  }

  function addQuestion(record, lecture, text, now) {
    const next = clean(record);
    if (next.enabled) next.questions.push({ lecture, text, at: now });
    return clean(next);
  }

  // Current lecture first, then recent unresolved mistakes. Corrected ones from other lectures stay local.
  // Questions from the open chat session are omitted because the service already holds that short history.
  function share(record, lecture, language, before) {
    const { enabled, notes, practice, questions } = clean(record);
    if (!enabled) return null;
    const rows = Object.entries(practice).map(([id, entry]) => ({
      id, at: entry.at, current: id === lecture,
      missed: Object.values(entry.missed).filter(item => id === lecture || !item.fixed)
        .sort((a, b) => a.fixed - b.fixed || b.times - a.times).slice(0, SHARED.missed)
        .map(item => ({ question: item.label[language], last_answer: item.answer, times: item.times, corrected: item.fixed }))
    })).filter(row => row.missed.length).sort((a, b) => b.current - a.current || b.at - a.at).slice(0, SHARED.practice);
    const value = {
      notes,
      mistakes: rows.map(row => ({ lecture_id: row.id, items: row.missed })),
      passed_lectures: Object.keys(practice).filter(id => practice[id].passed).sort(),
      earlier_questions: questions.filter(item => item.at < before).slice(-SHARED.questions).map(item => ({ lecture_id: item.lecture, text: item.text }))
    };
    return Object.values(value).some(list => list.length) ? value : null;
  }

  function describe(value, zh) {
    if (!value) return zh ? "目前没有可发送的内容。" : "Nothing to send yet.";
    const lines = [];
    const add = (title, rows) => { if (rows.length) lines.push(title, ...rows.map(row => "- " + row)); };
    add(zh ? "我的备注" : "My notes", value.notes);
    add(zh ? "练习中的错误" : "Practice mistakes", value.mistakes.flatMap(entry => entry.items.map(item =>
      `${entry.lecture_id} · ${item.question} · ${item.last_answer} · ×${item.times}${item.corrected ? (zh ? " · 已改正" : " · corrected") : ""}`)));
    add(zh ? "已通过的练习" : "Practice passed", value.passed_lectures.length ? [value.passed_lectures.join(", ")] : []);
    add(zh ? "以前问过的问题" : "Earlier questions", value.earlier_questions.map(item => `${item.lecture_id} · ${item.text}`));
    return lines.join("\n");
  }

  function init(document, window) {
    const root = document.querySelector("[data-learning-record]");
    let record = clean(null), saved = true, since = Infinity;
    function read() {
      try { record = clean(JSON.parse(window.localStorage.getItem(KEY))); }
      catch (_) { record = clean(record); }
    }
    // Other tabs may have written since the last render, so each change starts from storage.
    function update(change) {
      if (saved) read();
      record = clean(change(record));
      try { window.localStorage.setItem(KEY, JSON.stringify(record)); saved = true; }
      catch (_) { saved = false; }
      render();
    }
    const api = {
      share: (lecture, language) => share(record, lecture, language, since),
      addQuestion: (lecture, text) => { if (record.enabled) update(value => addQuestion(value, lecture, text, Date.now())); },
      // The preview follows the open session, so it always matches the next message.
      setSession(start, supported) {
        if (root) root.querySelector("[data-record-unsupported]").hidden = supported;
        if (start !== since) { since = start; render(); }
      }
    };
    let render = () => {};
    read();
    document.addEventListener("ece685:practice", event => { if (record.enabled) update(value => addPractice(value, event.detail, Date.now())); });
    if (!root) return api;

    const zh = root.dataset.lang === "zh", lecture = root.dataset.lectureId;
    const find = name => root.querySelector(`[data-record-${name}]`);
    const words = (cn, en) => zh ? cn : en;
    function row(list, text, remove) {
      const item = document.createElement("li"), label = document.createElement("span"), button = document.createElement("button");
      label.textContent = text;
      button.type = "button"; button.textContent = words("删除", "Delete");
      button.setAttribute("aria-label", words("删除：", "Delete: ") + text);
      button.addEventListener("click", () => { update(remove); find("summary").focus(); });
      item.append(label, button); list.append(item);
    }
    function noteRow(text, index) {
      const item = document.createElement("li"), input = document.createElement("input"), button = document.createElement("button");
      input.type = "text"; input.maxLength = LENGTH.note; input.value = text;
      input.setAttribute("aria-label", words("备注 ", "Note ") + (index + 1));
      input.addEventListener("change", () => update(value => { value.notes[index] = input.value; return value; }));
      button.type = "button"; button.textContent = words("删除", "Delete");
      button.setAttribute("aria-label", words("删除备注 ", "Delete note ") + (index + 1));
      button.addEventListener("click", () => { update(value => { value.notes.splice(index, 1); return value; }); find("summary").focus(); });
      item.append(input, button); find("notes").append(item);
    }
    render = () => {
      const entries = Object.entries(record.practice).sort((a, b) => b[1].at - a[1].at);
      const count = record.notes.length + record.questions.length + entries.reduce((sum, [, entry]) => sum + Object.keys(entry.missed).length + (entry.passed ? 1 : 0), 0);
      find("enabled").checked = record.enabled;
      find("state").textContent = (record.enabled ? words("已开启", "On") : words("未开启", "Off")) + (count ? words(` · ${count} 条`, ` · ${count} ${count === 1 ? "item" : "items"}`) : "");
      find("editor").hidden = !record.enabled && !count;
      find("unsaved").hidden = saved;
      find("add").hidden = !record.enabled || record.notes.length >= STORED.notes;
      find("notes").replaceChildren(); record.notes.forEach(noteRow);
      const list = find("items"); list.replaceChildren();
      for (const [id, entry] of entries) {
        for (const [key, item] of Object.entries(entry.missed))
          row(list, `${id} · ${item.label[zh ? "zh" : "en"]} · ${words(`答错 ${item.times} 次`, `missed ×${item.times}`)}${item.fixed ? words(" · 已改正", " · corrected") : ""}`,
            value => { if (value.practice[id]) delete value.practice[id].missed[key]; return value; });
        if (entry.passed) row(list, `${id} · ${words("练习已通过", "practice passed")}`, value => { if (value.practice[id]) value.practice[id].passed = false; return value; });
      }
      record.questions.slice().reverse().forEach(question => row(list, `${question.lecture} · ${words("问过：", "asked: ")}${question.text}`,
        value => { value.questions = value.questions.filter(item => item.at !== question.at || item.text !== question.text); return value; }));
      find("empty").hidden = list.childNodes.length > 0;
      find("preview").hidden = !record.enabled;
      find("preview-text").textContent = describe(share(record, lecture, zh ? "zh" : "en", since), zh);
      find("clear").hidden = !count;
    };
    find("enabled").addEventListener("change", event => update(value => ({ ...value, enabled: event.target.checked })));
    find("add").addEventListener("submit", event => {
      event.preventDefault();
      const input = find("note");
      if (!input.value.trim()) return;
      update(value => { value.notes.push(input.value); return value; });
      input.value = ""; input.focus();
    });
    find("clear").addEventListener("click", () => {
      if (!window.confirm(words("删除这个浏览器里的全部学习记录？此操作无法撤销。", "Delete the whole learning record in this browser? This cannot be undone."))) return;
      update(value => ({ enabled: value.enabled })); find("summary").focus();
    });
    window.addEventListener("storage", event => { if (event.key === KEY || event.key === null) { read(); render(); } });
    render();
    return api;
  }

  return { KEY, clean, addPractice, addQuestion, share, describe, init };
});
