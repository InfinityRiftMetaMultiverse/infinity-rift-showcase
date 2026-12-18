// Public Grants.gov data only. Keep the upstream session envelope on the server.
const api = "https://api.grants.gov/v1/api/";
async function request(route, payload) {
  const r = await fetch(api + route, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(9500),
  });
  if (!r.ok) throw Error("upstream");
  const { data } = await r.json();
  if (!data) throw Error("upstream");
  return data;
}
module.exports = async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return res.status(405).json({ error: "Use GET" });
  const {
    q = "",
    school = "",
    sort = "",
    titles = "0",
    page = "1",
    id,
  } = req.query;
  if (
    [q, school, sort, page, titles].some((x) => typeof x !== "string") ||
    q.length > 110 ||
    !/^[1-9]\d{0,2}$/.test(page)
  )
    return res.status(400).json({ error: "Check your search" });
  try {
    let result;
    if (id !== undefined) {
      if (typeof id !== "string" || !/^\d{3,10}$/.test(id))
        return res.status(400).json({ error: "Check the opportunity number" });
      const d = await request("fetchOpportunity", {
          opportunityId: Number(id),
        }),
        s = d.synopsis;
      if (!s || String(d.id) !== id || d.draftMode === true)
        throw Error("no details");
      result = {
        id,
        summary: String(s.synopsisDesc || "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 3500),
        ceiling: s.awardCeiling,
        awards: s.numberOfAwards,
        cost: s.costSharing,
        applicants: (s.applicantTypes || []).map((x) => x.description),
        deadline: s.responseDateStr,
        notes: String(s.responseDateDesc || "")
          .replace(/<[^>]+>/g, " ")
          .slice(0, 1800),
      };
    } else {
      const needle = q.trim().toLowerCase().replace(/^"|"$/g, "");
      const strict = titles === "1" && needle.length > 0;
      const start = (+page - 1) * 10;
      const d = await request("search2", {
        keyword:
          /\s/.test(q.trim()) && !q.includes('"')
            ? '"' + q.trim() + '"'
            : q.trim(),
        rows: strict ? 100 : 10,
        oppStatuses: "posted",
        sortBy: sort === "due" ? "closeDate|asc" : "openDate|desc",
        startRecordNum: strict ? 0 : start,
        ...(school === "1" ? { eligibilities: "05" } : {}),
      });
      if (!Array.isArray(d.oppHits) || !Number.isInteger(Number(d.hitCount)))
        throw Error("no data");
      const hits = d.oppHits
        .filter((x) => /^\d+$/.test(x.id) && x.oppStatus === "posted")
        .map(
          ({ id, title, number, agency, agencyCode, openDate, closeDate }) => ({
            id,
            title,
            number,
            agency,
            agencyCode,
            openDate,
            closeDate,
          }),
        );
      const matches = strict
        ? hits.filter((x) => String(x.title).toLowerCase().includes(needle))
        : hits;
      result = {
        count: strict ? matches.length : Number(d.hitCount),
        rows: strict ? matches.slice(start, start + 10) : matches,
        asOf: new Date().toISOString(),
        ...(strict
          ? { available: Number(d.hitCount), scanned: d.oppHits.length }
          : {}),
      };
    }
    res.setHeader(
      "Cache-Control",
      "public, max-age=60, s-maxage=300, stale-while-revalidate=300",
    );
    return res.status(200).json(result);
  } catch {
    return res.status(503).json({ error: "Grants.gov is unavailable" });
  }
};
