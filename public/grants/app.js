"use strict";
const $ = (s) => document.querySelector(s),
  q = $("#q"),
  district = $("#district"),
  sort = $("#sort"),
  list = $("#list"),
  pager = $("#pager"),
  heading = $("#heading"),
  source = $("#source"),
  dialog = $("dialog");
const escape = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const titles = $("#titles");
const link = (id) =>
  "https://www.grants.gov/search-results-detail/" + encodeURIComponent(id);
function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem("gf-" + key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function write(key, val) {
  try {
    localStorage.setItem("gf-" + key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}
let saved = read("shortlist"),
  recent = read("searches"),
  rows = [],
  active = null,
  seq = 0,
  page = 1,
  book = false,
  committed = "";
// Keep shortlist durability separate from search provenance and recent searches.
let pendingSave = false;
const storageNote = document.createElement("div"),
  storageText = document.createElement("span"),
  retrySave = document.createElement("button");
storageNote.setAttribute("role", "status");
storageNote.className = "note";
storageNote.hidden = true;
retrySave.type = "button";
retrySave.className = "gold";
retrySave.textContent = "Retry save";
retrySave.onclick = () => {
  persistShortlist();
  if (!pendingSave)
    (dialog.open ? $(".actions .save") : heading).focus({
      preventScroll: true,
    });
};
storageNote.append(storageText, " ", retrySave);
source.after(storageNote);
function storageStatus() {
  if (book)
    source.textContent =
      (saved.length && !pendingSave ? "Saved on this device · " : "") +
      "Check the official notice for changes.";
  storageNote.hidden = !pendingSave;
  if (dialog.open && storageNote.parentNode !== $(".actions"))
    $(".actions").append(storageNote);
  if (!dialog.open && storageNote.parentNode !== source.parentNode)
    source.after(storageNote);
  if (!pendingSave) return;
  storageText.textContent =
    "Your shortlist changes are only on this page. " +
    (saved.length
      ? "Export a CSV from Shortlist before reloading."
      : "Reloading may bring back removed grants.");
}
function persistShortlist() {
  pendingSave = !write("shortlist", saved);
  storageStatus();
}
const bookmark = (on) =>
  '<svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true"><path d="M2 2H14V16L8 12L2 16Z" stroke="currentColor" stroke-width="1.6" fill="' +
  (on ? "currentColor" : "none") +
  '"/></svg> ' +
  (on ? "Saved" : "Save");
const date = (x) => {
  const d = Date.parse(x);
  return Number.isFinite(d)
    ? new Date(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
};
function saveButton(x) {
  const on = saved.some((y) => y.id === x.id);
  return (
    '<button class="save" data-id="' +
    escape(x.id) +
    '" aria-pressed="' +
    on +
    '" aria-label="' +
    (on ? "Remove " : "Save ") +
    noticeText(x.number) +
    '">' +
    bookmark(on) +
    "</button>"
  );
}
function render() {
  $("#n").textContent = saved.length;
  $("#csv").hidden = !book || !saved.length;
  list.innerHTML = rows
    .map((x, i) => {
      const days = Math.round(
        (Date.parse(x.closeDate) - new Date().setHours(0, 0, 0, 0)) / 86400000,
      );
      const due = date(x.closeDate);
      return (
        '<article><div class="icon" aria-hidden="true">' +
        escape((x.agencyCode || "US").split("-").pop().slice(0, 5)) +
        '</div><div><div class="agency">' +
        noticeText(x.agency || x.agencyCode) +
        '</div><button class="title" data-index="' +
        i +
        '">' +
        noticeText(x.title) +
        '</button><div class="meta"><span class="deadline ' +
        (days < 15 ? "urgent" : "") +
        '">' +
        (due
          ? (days < 0
              ? "Closed "
              : days === 0
                ? "Closes today · "
                : "Listed close ") + due
          : "Check deadline") +
        "</span><span>" +
        noticeText(x.number) +
        "</span><span>Posted " +
        date(x.openDate) +
        "</span></div></div>" +
        saveButton(x) +
        "</article>"
      );
    })
    .join("");
  if (!rows.length)
    list.innerHTML =
      '<div class="empty"><h3>' +
      (book ? "Build your first shortlist" : "No matches in this search") +
      "</h3><p>" +
      (book
        ? "Save an opportunity to compare deadlines or export it for your team."
        : "Try a broader topic, turn off the title filter or include all applicant types.") +
      "</p><button data-reset>Explore education grants →</button>" +
      (!book && district.checked
        ? "<button data-broader>All applicant types →</button>"
        : "") +
      "</div>";
}
// Decode notice text once. Never interpret an upstream value as an HTML fragment.
const entities = {
  amp: "&",
  quot: '"',
  apos: "'",
  nbsp: " ",
  gt: ">",
  lt: "<",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  bull: "•",
};
function decode(s) {
  return String(s ?? "")
    .replace(
      /&([a-zA-Z]{2,24}|#\d{1,8}|#[xX][\da-fA-F]{1,6});/g,
      (raw, key) => {
        if (key[0] !== "#")
          return Object.hasOwn(entities, key) ? entities[key] : raw;
        const code =
          key[1].toLowerCase() === "x"
            ? parseInt(key.slice(2), 16)
            : Number(key.slice(1));
        return code >= 32 &&
          code <= 0x10ffff &&
          (code < 0xd800 || code > 0xdfff)
          ? String.fromCodePoint(code)
          : raw;
      },
    )
    .replace(/[\u200b\ufeff]/g, "")
    .replace(/\u00a0/g, " ");
}
const noticeText = (x) => escape(decode(x));
async function details(x) {
  active = x;
  $("#detail").innerHTML =
    '<div class="agency">' +
    noticeText(x.number) +
    '</div><h2 id="program">' +
    noticeText(x.title) +
    "</h2><p>" +
    noticeText(x.agency) +
    " · " +
    (date(x.closeDate)
      ? "Listed close " + date(x.closeDate)
      : "Check deadline") +
    '</p><p class="note">Check the official notice for earlier deadlines, including letters of intent and pre-proposals.</p><div id="info" aria-live="polite">Getting the official summary…</div><div class="actions"><a class="action" target="_blank" rel="noopener noreferrer" href="' +
    link(x.id) +
    '">View on Grants.gov ↗</a>' +
    saveButton(x) +
    "</div>";
  dialog.showModal();
  dialog.scrollTop = 0;
  storageStatus();
  try {
    const r = await fetch("api/search?id=" + encodeURIComponent(x.id));
    if (!r.ok) throw Error();
    const d = await r.json();
    if (x !== active) return;
    const value =
      Number(d.ceiling) > 0
        ? "$" + Number(d.ceiling).toLocaleString("en-US")
        : "See notice";
    $("#info").innerHTML =
      '<div class="figures"><span>Award ceiling<b>' +
      value +
      "</b></span><span>Expected awards<b>" +
      escape(d.awards || "See notice") +
      "</b></span><span>Cost sharing<b>" +
      (d.cost === true ? "Yes" : d.cost === false ? "No" : "See notice") +
      "</b></span></div>" +
      (d.notes
        ? "<h3>Deadline notes</h3><p>" + noticeText(d.notes) + "</p>"
        : "") +
      "<h3>Program summary</h3><p>" +
      noticeText(d.summary || "See the full federal notice.") +
      (d.summary?.length >= 3500 ? "…" : "") +
      "</p><h3>Applicant types</h3><p>" +
      noticeText((d.applicants || []).join(" · ") || "Check the full notice") +
      "</p><p>Review the official notice for restrictions and updates before applying.</p>";
  } catch {
    if (x === active)
      $("#info").textContent =
        "The summary could not be loaded. Open the full notice below for funding amounts and eligibility.";
  }
}
function params(pg) {
  return new URLSearchParams({
    q: q.value.trim(),
    school: district.checked ? "1" : "0",
    sort: sort.value,
    page: pg,
    ...(titles.checked ? { titles: "1" } : {}),
  });
}
function saveState() {
  const u = new URL(location.href);
  u.search = book ? "saved=1" : committed;
  history.replaceState(null, "", u);
}
async function search(pg = 1, scroll = false, query = params(pg)) {
  const ticket = ++seq,
    term = query.get("q"),
    strict = query.get("titles") === "1";
  query.set("page", pg);
  page = pg;
  book = false;
  committed = query.toString();
  saveState();
  $("#finder").hidden = $(".tools").hidden = false;
  $("#csv").hidden = true;
  $("#saved").setAttribute("aria-pressed", "false");
  $("#discover").setAttribute("aria-pressed", "true");
  source.textContent = "Checking posted opportunities…";
  heading.textContent = "Searching Grants.gov…";
  list.innerHTML = pager.innerHTML = "";
  rows = [];
  if (scroll) {
    $("#results").scrollIntoView();
    heading.focus({ preventScroll: true });
  }
  let data,
    backup = false;
  try {
    const r = await fetch("api/search?" + committed, {
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) throw Error();
    data = await r.json();
    if (!Array.isArray(data.rows)) throw Error();
  } catch {
    if (ticket !== seq) return;
    try {
      const snap = await (await fetch("snapshot.json")).json();
      backup = true;
      const today = new Date().setHours(0, 0, 0, 0);
      let a = snap.rows.filter(
        (x) =>
          (x.school || query.get("school") !== "1") &&
          (!Date.parse(x.closeDate) || Date.parse(x.closeDate) >= today),
      );
      const needle = term.toLowerCase().replace(/^"|"$/g, "");
      if (strict && needle)
        a = a.filter((x) => decode(x.title).toLowerCase().includes(needle));
      else if (needle && needle !== "education")
        a = a.filter((x) =>
          decode([x.title, x.agency, x.number].join(" "))
            .toLowerCase()
            .includes(needle),
        );
      if (query.get("sort") === "due")
        a.sort(
          (a, b) =>
            (Date.parse(a.closeDate) || Infinity) -
            (Date.parse(b.closeDate) || Infinity),
        );
      if (pg > Math.ceil(a.length / 10)) pg = 1;
      data = {
        count: a.length,
        rows: a.slice((pg - 1) * 10, pg * 10),
        asOf: snap.asOf,
      };
    } catch {
      if (ticket === seq) {
        heading.textContent = "Search unavailable";
        source.innerHTML =
          'Please retry or <a href="https://www.grants.gov/search-grants">search Grants.gov directly ↗</a>.';
      }
      return;
    }
  }
  if (ticket !== seq) return;
  // Saved links can outlive their last page as notices close. Retry at most once.
  const pages = Math.ceil(data.count / 10);
  if (!backup && pg > 1 && pg > pages && pages > 0)
    return search(1, false, query);
  if (!pages) pg = 1;
  if (page !== pg) {
    page = pg;
    query.set("page", page);
    committed = query.toString();
    saveState();
  }
  rows = data.rows;
  render();
  heading.textContent =
    Number(data.count).toLocaleString("en-US") +
    (data.count === 1 ? " opportunity" : " opportunities");
  const stamp = new Date(data.asOf).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  source.innerHTML = backup
    ? "Live search unavailable. Showing an education snapshot from " +
      escape(stamp) +
      " · <button data-retry>Retry</button>"
    : '<span class="live">Grants.gov</span> &nbsp;·&nbsp; Checked ' +
      escape(stamp) +
      " &nbsp;·&nbsp; Select a title for details";
  if (!backup && term) {
    if (strict && !rows.length) {
      const empty = list.querySelector(".empty");
      empty.querySelector("h3").textContent = "No matching titles";
      empty.querySelector("p").textContent =
        "Search the full notice to include programs that mention this topic in the description.";
      const widen = document.createElement("button");
      widen.textContent = "Search full notices →";
      widen.onclick = () => {
        titles.checked = false;
        search();
      };
      empty.querySelector("p").after(widen);
    }
    const note = document.createElement("span");
    note.className = "scope";
    note.textContent = strict
      ? data.scanned < data.available
        ? "Title filter applied to the first " +
          data.scanned +
          " of " +
          data.available +
          " notices in this order. Narrow the phrase for more specific results."
        : "Title filter applied to all matching notices."
      : "Results can match the description as well as the title. Check the notice for eligibility.";
    source.append(note);
  }
  if (page > 1 || pages > 1)
    pager.innerHTML =
      (page > 1
        ? '<button data-page="' + (page - 1) + '">← Previous</button>'
        : "") +
      "<span>Page " +
      page +
      " of " +
      Math.max(page, pages) +
      "</span>" +
      (pages > page
        ? '<button data-page="' + (page + 1) + '">Next →</button>'
        : "");
  if (term && !backup && data.count) {
    recent = [term, ...recent.filter((x) => x !== term)].slice(0, 5);
    write("searches", recent);
  }
}
function shortlist() {
  seq++;
  book = true;
  saveState();
  $("#finder").hidden = $(".tools").hidden = true;
  $("#saved").setAttribute("aria-pressed", "true");
  $("#discover").setAttribute("aria-pressed", "false");
  heading.textContent = "Your shortlist";
  pager.innerHTML = "";
  storageStatus();
  rows = saved;
  render();
  if (recent.length)
    pager.innerHTML =
      "<span>Recent searches</span>" +
      recent
        .map(
          (x) =>
            '<button data-topic="' + escape(x) + '">' + escape(x) + "</button>",
        )
        .join("");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const a = b.dataset;
  if (a.index !== undefined) details(rows[+a.index]);
  if (a.id) {
    const x = rows.find((y) => y.id === a.id) || active;
    if (!x) return;
    const on = saved.some((y) => y.id === a.id);
    saved = on ? saved.filter((y) => y.id !== a.id) : [x, ...saved];
    persistShortlist();
    if (book) rows = saved;
    render();
    if (dialog.open) {
      $(".actions .save").outerHTML = saveButton(x);
      $(".actions .save").focus();
    } else {
      const btn = [...list.querySelectorAll(".save")].find(
        (el) => el.dataset.id === a.id,
      );
      (btn || heading).focus({ preventScroll: true });
    }
  }
  if (a.page) search(+a.page, true);
  if ("retry" in a) search(page);
  if ("broader" in a) {
    district.checked = false;
    search();
  }
  if ("reset" in a) {
    q.value = "education";
    district.checked = true;
    titles.checked = false;
    search();
  }
  if (b.closest(".topics") || a.topic) {
    q.value = a.topic || b.textContent;
    titles.checked = false;
    search();
  }
});
$("#search").onsubmit = (e) => {
  e.preventDefault();
  search();
};
district.onchange = sort.onchange = titles.onchange = () => search();
$("#saved").onclick = shortlist;
$("#discover").onclick = () => search(page);
$(".close").onclick = () => dialog.close();
dialog.onclose = () => {
  active = null;
  storageStatus();
};
dialog.onclick = (e) => {
  if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left)
    dialog.close();
};
$("#csv").onclick = () => {
  const cell = (x) =>
    '"' +
    decode(x)
      .replace(/^\s*[=+\-@]/, (m) => "'" + m)
      .replace(/"/g, '""') +
    '"';
  const csv = [
    ["Program", "Agency", "Opportunity", "Deadline", "Official notice"],
    ...saved.map((x) => [x.title, x.agency, x.number, x.closeDate, link(x.id)]),
  ]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "GrantForge-shortlist.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const init = new URLSearchParams(location.search);
q.value = (init.get("q") ?? "education").slice(0, 110);
district.checked = init.get("school") !== "0";
sort.value = init.get("sort") === "due" ? "due" : "new";
$("#n").textContent = saved.length;
titles.checked = init.get("titles") === "1";
if (init.has("saved")) shortlist();
else search(Math.min(999, Math.max(1, parseInt(init.get("page")) || 1)));
