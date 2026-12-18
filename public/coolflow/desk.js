"use strict";
const $ = (s) => document.querySelector(s);
const seed = [
  {
    name: "Jamie R.",
    issue: "No cooling",
    source: "Google Ads",
    channel: "Missed call",
    area: "North",
    priority: "Urgent",
    text: "The downstairs unit stopped cooling. Can you send someone today?",
    reply:
      "We can check the next opening. What ZIP code are you in, and is the unit still running?",
    answer: "75503. The fan is running, but it’s blowing warm air.",
    skill: "Repair",
    slots: [0, 1],
    time: "8:14 AM",
  },
  {
    name: "Sam P.",
    issue: "System replacement",
    source: "Website",
    channel: "Web chat",
    area: "West",
    priority: "Estimate",
    text: "I’d like to replace two older units. Could I get an estimate?",
    reply:
      "We can arrange a site visit. How large is your home, and which day works best?",
    answer: "About 2,200 square feet. Tomorrow afternoon would be ideal.",
    skill: "Install",
    slots: [2, 3],
    time: "8:22 AM",
  },
  {
    name: "Drew K.",
    issue: "Seasonal tune-up",
    source: "Organic search",
    channel: "SMS",
    area: "Central",
    priority: "Routine",
    text: "Can I schedule maintenance for my heat pump?",
    reply: "Absolutely. Will this be for one system, and is today convenient?",
    answer: "One system. I’m available this afternoon.",
    skill: "Maintenance",
    slots: [1, 4],
    time: "8:35 AM",
  },
];
const shifts = [
  ["Alex", "Today · 10 AM"],
  ["Robin", "Today · 2 PM"],
  ["Maya", "Tomorrow · 1 PM"],
  ["Lee", "Tomorrow · 4 PM"],
  ["Robin", "Today · 4 PM"],
];
let jobs,
  current = 0;
function reset() {
  jobs = seed.map((x) => ({ ...x, state: 0, slot: null }));
  current = 0;
  render();
}
const steps = ["New", "Qualified", "Review", "Booked"];
function render() {
  const j = jobs[current],
    booked = jobs.filter((x) => x.state === 3);
  const busy = (i) => booked.some((x) => x.slot === i);
  $("#stats").innerHTML = [
    ["Awaiting reply", jobs.filter((x) => !x.state).length],
    ["In progress", jobs.filter((x) => [1, 2].includes(x.state)).length],
    ["Booked visits", booked.length],
  ]
    .map(([a, b]) => "<div><b>" + b + "</b><span>" + a + "</span></div>")
    .join("");
  $("#jobs").innerHTML = jobs
    .map(
      (x, i) =>
        '<button data-job="' +
        i +
        '" aria-pressed="' +
        (i === current) +
        '"><span>' +
        x.name +
        "<i>" +
        x.time +
        "</i></span><b>" +
        x.issue +
        '</b><em class="s' +
        x.state +
        '">' +
        steps[x.state] +
        "</em></button>",
    )
    .join("");
  $("#job").innerHTML =
    "<small>" +
    j.channel.toUpperCase() +
    " &nbsp; / &nbsp; " +
    j.source.toUpperCase() +
    "</small><h2>" +
    j.issue +
    "</h2><p>" +
    j.area +
    " zone &nbsp; · &nbsp; " +
    j.priority +
    " &nbsp; · &nbsp; " +
    j.skill +
    '</p><div class="track">' +
    steps
      .map(
        (t, i) =>
          '<div class="' + (i <= j.state ? "done" : "") + '">' + t + "</div>",
      )
      .join("") +
    "</div>";
  const bubble = (who, text, cls = "") =>
    '<div class="bubble ' + cls + '"><b>' + who + "</b>" + text + "</div>";
  $("#activity").innerHTML =
    bubble(j.name, j.text) +
    bubble(
      j.state ? "CoolFlow" : "CoolFlow · Suggested reply",
      j.reply,
      "aria",
    ) +
    (j.state ? bubble(j.name, j.answer) : "");
  const action = (label, id = "next") =>
    '<button data-action="' + id + '">' + label + "</button>";
  const slotLabel = (i) => shifts[i].join(" &nbsp;·&nbsp; ");
  $("#controls").innerHTML = [
    "<p>Preview the automated response and the customer’s reply.</p>" +
      action("Simulate reply →"),
    "<strong>Choose a visit</strong>" +
      j.slots
        .map(
          (i) =>
            '<button class="slot" data-slot="' +
            i +
            '" ' +
            (busy(i) ? "disabled" : "") +
            ">" +
            slotLabel(i) +
            (busy(i) ? " · Busy" : " →") +
            "</button>",
        )
        .join(""),
    j.slot === null
      ? ""
      : "<strong>Confirm the assignment</strong><p>" +
        slotLabel(j.slot) +
        "<br>" +
        j.name +
        " · " +
        j.issue +
        "</p>" +
        action("Confirm visit") +
        action("Change time", "edit"),
    j.slot === null
      ? ""
      : '<strong class="success">✓ Visit confirmed</strong><p>' +
        slotLabel(j.slot) +
        "</p>" +
        action("Reschedule", "edit"),
  ].at(j.state);
  $("#board").innerHTML = booked.length
    ? booked
        .slice()
        .sort((a, b) => a.slot - b.slot)
        .map(
          (x) =>
            '<button data-job="' +
            jobs.indexOf(x) +
            '"><small>' +
            shifts[x.slot][1] +
            "</small><b>" +
            x.issue +
            "</b>" +
            shifts[x.slot][0] +
            " → " +
            x.name +
            "</button>",
        )
        .join("")
    : '<div class="blank"><svg width="52" height="52" viewBox="0 0 48 48" stroke="currentColor" stroke-width="2.5" fill="none"><rect x="5" y="8" width="38" height="34" rx="8"/><path d="M5 18h38M14 4v9M34 4v9M17 29l5 5 10-11"/></svg><b>Open schedule</b>Confirmed visits appear here.</div>';
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id === "reset") {
    reset();
    return;
  }
  const d = b.dataset,
    j = jobs[current];
  if ("job" in d) {
    current = Number(d.job);
    render();
    if (innerWidth < 801) document.querySelector(".workspace").scrollIntoView();
    return;
  }
  if ("slot" in d) {
    j.slot = +d.slot;
    j.state = 2;
  }
  if (d.action === "next") {
    if (
      j.state === 2 &&
      jobs.some((x) => x !== j && x.slot === j.slot && x.state === 3)
    ) {
      j.state = 1;
      j.slot = null;
      render();
      $("#controls strong").textContent =
        "That time was just taken. Choose another visit.";
      return;
    }
    j.state++;
  }
  if (d.action === "edit") {
    j.slot = null;
    j.state = 1;
  }
  render();
  $("#controls button:not(:disabled)")?.focus({ preventScroll: true });
  if (innerWidth < 801) $("#controls").scrollIntoView({ block: "nearest" });
});
reset();
