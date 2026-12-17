// Full precision until the final $50 planning bands. No contractor data.
(function (root) {
  const types = ["Central AC", "Heat pump", "AC + gas furnace"];
  const tiers = ["Good", "Better", "Best"];
  const defaults = {
    equipment: 2900,
    labor: 1750,
    parts: 680,
    warranty: 175,
    maintenance: 130,
    margin: 27,
    floor: 20,
  };
  function calculate(input, book = defaults) {
    const { area, type, size, access, zip } = input;
    if (
      !Number.isInteger(area) ||
      area < 500 ||
      area > 5000 ||
      !types.includes(type) ||
      ![0, 1.5, 2, 2.5, 3, 3.5, 4, 5].includes(size) ||
      !["Open", "Restricted"].includes(access) ||
      !/^\d{5}$/.test(zip) ||
      zip === "00000"
    )
      throw Error("Check home size, equipment and ZIP code.");
    for (const k in defaults)
      if (!Number.isFinite(book[k]) || book[k] < 0 || book[k] > 50000)
        throw Error("Review price book values.");
    if (
      book.equipment < 500 ||
      book.labor < 100 ||
      book.floor < 10 ||
      book.margin < book.floor ||
      book.margin > 60
    )
      throw Error("Review costs and the minimum margin.");
    const n =
      size || Math.max(1.5, Math.min(5, Math.ceil((area / 600) * 2) / 2));
    const review = !size || area / n < 400 || area / n > 900;
    const prices = tiers.map((tier, i) => {
      const cost =
        book.equipment * [1, 1.26, 1.65][i] +
        [0, 700, 1490][types.indexOf(type)] +
        (n - 1.5) * 520 +
        book.labor +
        book.parts +
        book.warranty * (i + 1) +
        book.maintenance +
        (access === "Restricted" ? 810 : 0);
      const low = Math.ceil(cost / (1 - book.margin / 100) / 50) * 50;
      return { tier, low, high: Math.ceil((low * 1.13) / 50) * 50 };
    });
    return { version: "2026-12-17", prices, tons: n, review };
  }
  const model = { types, tiers, defaults, calculate };
  if (typeof module !== "undefined") module.exports = model;
  else root.Quotes = model;
})(globalThis);
