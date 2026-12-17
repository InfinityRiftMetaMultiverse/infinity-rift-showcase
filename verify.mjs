import assert from "node:assert/strict";
import model from "./src/estimate.cjs";
import fs from "node:fs";
const base = {
  zip: "78626",
  area: 1800,
  type: "Heat pump",
  size: 3,
  access: "Open",
};
for (const type of model.types) {
  let prior = 0;
  for (const size of [1.5, 2, 2.5, 3, 3.5, 4, 5]) {
    const { prices } = model.calculate({ ...base, size, type });
    assert.equal(prices.length, 3);
    for (const x of prices)
      assert.ok(Number.isSafeInteger(x.low) && x.low < x.high);
    assert.ok(
      prices[0].low > prior &&
        prices[0].low < prices[1].low &&
        prices[1].low < prices[2].low,
    );
    prior = prices[0].low;
  }
}
for (const area of [-2, 0, NaN, 25000])
  assert.throws(() => model.calculate({ ...base, area }));
assert.throws(() => model.calculate(base, { ...model.defaults, margin: 18 }));
assert.equal(model.calculate({ ...base, size: 0 }).review, true);
assert.equal(model.calculate({ ...base, size: 5 }).review, true);
assert.equal(model.calculate({ ...base, size: 1.5 }).review, true);
assert.equal(model.calculate({ ...base, size: 3 }).review, false);
const snapshot = JSON.parse(
  fs.readFileSync("public/grants/snapshot.json", "utf8"),
);
assert(snapshot.rows.length > 0);
for (const hit of snapshot.rows)
  assert.deepEqual(Object.keys(hit).sort(), [
    "agency",
    "agencyCode",
    "closeDate",
    "id",
    "number",
    "openDate",
    "school",
    "title",
  ]);
console.log(
  "Estimate bands, input limits, margin floor and grant data contract passed.",
);
