const assert = require("node:assert/strict");
const api = require("./search.cjs");
const fetchOriginal = global.fetch;
async function request(query, expect = 200) {
  let result = {};
  await api(
    { method: "GET", query },
    {
      setHeader() {},
      status(s) {
        result.status = s;
        return this;
      },
      json(data) {
        result.data = data;
      },
    },
  );
  assert.equal(result.status, expect);
  return result.data;
}
(async () => {
  let args;
  global.fetch = async (url, opt) => {
    args = JSON.parse(opt.body);
    return {
      ok: true,
      json: async () => ({
        data: {
          hitCount: 101,
          oppHits: Array.from({ length: 100 }, (_, i) => ({
            id: String(8000 + i),
            title: i % 2 === 0 ? "Literacy award" : "STEM award",
            oppStatus: "posted",
          })),
        },
      }),
    };
  };
  let p = await request({
    q: "LITERACY",
    titles: "1",
    school: "1",
    sort: "due",
    page: "3",
  });
  assert.equal(p.count, 50);
  assert.equal(args.startRecordNum, 0);
  assert.equal(args.eligibilities, "05");
  assert.equal(args.sortBy, "closeDate|asc");
  assert.equal(p.rows[0].id, "8040");
  assert.equal(p.available, 101);
  assert.equal(p.scanned, 100);
  await request({ q: "test", titles: ["1", "0"] }, 400);
  await request({ page: "0" }, 400);
  await request({ q: "literacy", school: "0", page: "3" });
  assert.equal(args.startRecordNum, 20);
  assert.equal(args.rows, 10);
  global.fetch = fetchOriginal;
  console.log(
    "Grant title, paging, applicant filter and malformed-input checks passed.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
