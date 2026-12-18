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
    return JSON.parse(localStorage.getItem("gf-" + key)) || [];
  } catch {
    return [];
  }
}
function write(key, val) {
  try {
    localStorage.setItem("gf-" + key, JSON.stringify(val));
  } catch {
    source.textContent =
      "Storage is unavailable. Your shortlist will last until you close this page.";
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
    escape(x.number) +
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
        escape(x.agency || x.agencyCode) +
        '</div><button class="title" data-index="' +
        i +
        '">' +
        escape(x.title) +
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
        escape(x.number) +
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
function decode(s) {
  return String(s || "").replace(
    /&(?:amp|quot|apos|nbsp|gt|lt|#39|#x27);/g,
    (x) =>
      ({
        "&amp;": "&",
        "&quot;": '"',
        "&apos;": "'",
        "&nbsp;": " ",
        "&lt;": "<",
        "&gt;": ">",
        "&#39;": "'",
        "&#x27;": "'",
      })[x],
  );
}
async function details(x) {
  active = x;
  $("#detail").innerHTML =
    '<div class="agency">' +
    escape(x.number) +
    '</div><h2 id="program">' +
    escape(x.title) +
    "</h2><p>" +
    escape(x.agency) +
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
        ? "<h3>Deadline notes</h3><p>" + escape(decode(d.notes)) + "</p>"
        : "") +
      "<h3>Program summary</h3><p>" +
      escape(decode(d.summary || "See the full federal notice.")) +
      (d.summary.length >= 3500 ? "…" : "") +
      "</p><h3>Applicant types</h3><p>" +
      escape(d.applicants.join(" · ") || "Check the full notice") +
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
async function search(pg = 1, scroll = false) {
  const ticket = ++seq;
  page = pg;
  book = false;
  committed = params(page).toString();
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
      let a = snap.rows.filter(
        (x) =>
          (x.school || !district.checked) &&
          (!Date.parse(x.closeDate) ||
            Date.parse(x.closeDate) >= new Date().setHours(0, 0, 0, 0)),
      );
      const term = q.value.trim().toLowerCase();
      if (titles.checked && term)
        a = a.filter((x) => x.title.toLowerCase().includes(term));
      else if (term && term !== "education")
        a = a.filter((x) =>
          [x.title, x.agency, x.number].join(" ").toLowerCase().includes(term),
        );
      if (sort.value === "due")
        a.sort(
          (a, b) =>
            (Date.parse(a.closeDate) || Infinity) -
            (Date.parse(b.closeDate) || Infinity),
        );
      data = {
        count: a.length,
        rows: a.slice((page - 1) * 10, page * 10),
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
  if (!backup && q.value.trim()) {
    if (titles.checked && !rows.length) {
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
    note.textContent = titles.checked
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
  const pages = Math.ceil(data.count / 10);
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
  const term = q.value.trim();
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
  source.textContent =
    "Saved on this device · Check the official notice for changes.";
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
    write("shortlist", saved);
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
};
dialog.onclick = (e) => {
  if (e.target === dialog && e.clientX < dialog.getBoundingClientRect().left)
    dialog.close();
};
$("#csv").onclick = () => {
  const cell = (x) =>
    '"' +
    String(x || "")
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
