// Offline adapter for the public teaching edition. No network writes or provider calls.
const day = 86400000;
const iso = (t) => new Date(t).toISOString();
const end = "2026-12-15T00:00:00Z";
const groups =
  "industry product rep team region channel stage outcome month quarter band age reason".split(
    " ",
  );
const deals = new Map();
let last;
async function load() {
  const response = await fetch("./fictional.bin");
  if (!response.ok) throw Error("Cannot load fictional records.");
  const d = await new Response(
    response.body.pipeThrough(new DecompressionStream("gzip")),
  ).json();
  for (const [
    key,
    id,
    t,
    r,
    kind,
    detail,
    name,
    amount_inr,
    stage,
  ] of d.records) {
    if (!deals.has(key))
      deals.set(key, {
        id: key,
        events: [],
        batch: key.startsWith("IN") ? d.india : d.original,
      });
    deals
      .get(key)
      .events.push({
        id,
        opportunity_id: key,
        t: t * 1000,
        r: r * 1000,
        kind,
        detail,
        name,
        amount_inr,
        stage,
        is_demo: true,
      });
  }
  for (const [
    id,
    industry,
    product,
    rep,
    team,
    region,
    channel,
    budget,
    authority,
    competition,
  ] of d.profiles) {
    deals.get(id).profile = {
      industry,
      product,
      rep,
      team,
      region,
      channel,
      authority,
      missing: !budget || !authority || !competition,
    };
  }
  return d;
}
const ready = load();
function visible(deal, cut) {
  const events = deal.events.filter((e) => e.t <= cut && e.r <= cut);
  const state = { name: null, amount_inr: null, stage: null, outcome: null },
    refs = {};
  for (const e of events) {
    for (const k of ["name", "stage", "amount_inr"])
      if (e[k] != null) {
        state[k] = e[k];
        refs[k] = e.id;
      }
    if (["won", "lost"].includes(e.kind)) {
      state.outcome = e.kind;
      refs.outcome = e.id;
    }
  }
  return { events, state, refs };
}
function population(batch, cut) {
  if (last?.batch === batch && last.cut === cut) return last.rows;
  const rows = [];
  for (const deal of deals.values()) {
    if (deal.batch !== batch) continue;
    const { events, state, refs } = visible(deal, cut);
    if (!events.length) continue;
    const first = events[0],
      latest = events.at(-1),
      amount = state.amount_inr;
    const changed = events.findLast((e) => e.stage)?.t;
    const opened = iso(first.t),
      age = (cut - changed) / day;
    rows.push({
      ...state,
      ...deal.profile,
      id: deal.id,
      is_demo: true,
      events,
      amount,
      opened,
      touched: iso(latest.t),
      changed,
      amount_source: refs.amount_inr,
      outcome_source: refs.outcome,
      cycle: state.outcome ? (latest.t - first.t) / day : null,
      reason: state.outcome === "lost" ? latest.detail : null,
      idle: Math.floor((cut - latest.t) / day),
      month: opened.slice(0, 7),
      quarter:
        opened.slice(0, 4) +
        "-Q" +
        (1 + Math.floor(new Date(first.t).getUTCMonth() / 3)),
      band:
        amount < 500000
          ? "1 · Under 5L"
          : amount < 1500000
            ? "2 · 5–15L"
            : amount < 3000000
              ? "3 · 15–30L"
              : "4 · 30L+",
      age: state.outcome
        ? "Closed"
        : age < 14
          ? "00–13d"
          : age < 30
            ? "14–29d"
            : "30d+",
    });
  }
  last = { batch, cut, rows };
  return rows;
}
function filter(rows, f) {
  return rows.filter(
    (r) =>
      groups.every((k) => !f[k] || f[k] === (r[k] ?? "Unknown")) &&
      (!f.q ||
        (r.id + " " + r.name).toLowerCase().includes(f.q.toLowerCase())) &&
      (!f.minimum || r.amount >= f.minimum) &&
      (!f.maximum || r.amount <= f.maximum) &&
      (!f.start || r.opened.slice(0, 10) >= f.start) &&
      (!f.end || r.opened.slice(0, 10) <= f.end) &&
      (!f.stalled || (!r.outcome && r.idle >= (f.days || 14))) &&
      (!f.incomplete || r.missing),
  );
}
const sum = (a) => a.reduce((s, x) => s + x, 0);
const avg = (a) => (a.length ? sum(a) / a.length : null);
function median(a) {
  a.sort((x, y) => x - y);
  return a.length
    ? (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2
    : null;
}
function stats(a, label) {
  const closed = a.filter((r) => r.outcome),
    won = closed.filter((r) => r.outcome === "won").map((r) => r.amount);
  const pending = a.filter((r) => !r.outcome),
    values = a.map((r) => r.amount),
    cycles = closed.map((r) => r.cycle);
  return {
    label,
    n: a.length,
    known: closed.length,
    wins: won.length,
    revenue: sum(won),
    pipeline: sum(values),
    active: sum(pending.map((r) => r.amount)),
    median: median(values),
    average: avg(values),
    biggest: Math.max(0, ...won),
    cycle: avg(cycles),
    median_cycle: median(cycles),
    missing: a.filter((r) => r.missing).length,
    stalled: pending.filter((r) => r.idle >= 14).length,
    latest: a.reduce((s, r) => (s > r.touched ? s : r.touched), ""),
  };
}
function aggregate(rows, key) {
  const buckets = new Map();
  for (const r of rows) {
    const name =
      key === "aging" ? r.stage + " · " + r.age : (r[key] ?? "Unknown");
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(r);
  }
  return [...buckets.keys()].sort().map((k) => stats(buckets.get(k), k));
}
function order(rows, key, desc = true) {
  return rows.sort((a, b) =>
    a[key] === b[key]
      ? a.id.localeCompare(b.id)
      : (a[key] > b[key] ? 1 : -1) * (desc ? -1 : 1),
  );
}
function page(rows, f) {
  const offset = ((+f.page || 1) - 1) * (+f.size || 25);
  return rows
    .slice(offset, offset + (+f.size || 25))
    .map((r) => ({ ...r, total: rows.length, events: undefined }));
}
function ask(d, rows, f, body, cut) {
  let q = body.question.toLowerCase();
  if (/what about|support|same|those/.test(q)) q = body.previous + " " + q;
  if (q.includes("south")) {
    rows = rows.filter((r) => r.region === "South");
    f.region = "South";
  }
  let note = "Opening cohorts · click to inspect records",
    findings = [];
  if (/inactiv|idle|incomplete/.test(q)) {
    const days = Number(q.match(/(\d+) days?/)?.[1] || 14);
    const matches = order(
      rows.filter((r) =>
        q.includes("incomplete") ? r.missing : !r.outcome && r.idle >= days,
      ),
      "idle",
    );
    findings = matches
      .slice(0, 25)
      .map((r) => ({ id: r.id, fact: r.name + " · " + r.idle + " days idle" }));
    note = matches.length + " matches · up to 25 shown";
  } else if (
    q.includes("forecast") &&
    f.batch === d.india &&
    cut >= Date.parse("2026-12-01")
  ) {
    const a = d.forecast.forecast;
    findings = [
      {
        field: "forecast",
        fact:
          "Half weighted pipeline (₹" +
          Math.round(a.weighted).toLocaleString("en-IN") +
          ") and half three-month average (₹" +
          Math.round(a.moving).toLocaleString("en-IN") +
          ")",
      },
    ];
    note = "December 2026 · full India batch";
  } else {
    const key = q.includes("channel")
      ? "channel"
      : q.includes("quarter")
        ? "quarter"
        : q.includes("rep")
          ? "rep"
          : q.includes("lost")
            ? "reason"
            : null;
    if (key) {
      let data = aggregate(rows, key).filter(
        (r) => r.known && r.label !== "Unknown",
      );
      if (key === "quarter") {
        const k =
          new Date(cut).getUTCFullYear() * 4 +
          Math.floor(new Date(cut).getUTCMonth() / 3);
        data = data.filter((r) =>
          [k - 1, k - 2].includes(
            +r.label.slice(0, 4) * 4 + Number(r.label.at(-1)) - 1,
          ),
        );
      }
      if (key === "rep") {
        const mean = stats(rows, "").cycle;
        data = data
          .filter((r) => r.known >= 3 && r.cycle > mean)
          .sort((a, b) => b.cycle - a.cycle);
      }
      if (key === "channel")
        data.sort((a, b) => b.wins / b.known - a.wins / a.known);
      findings = data.map((r) => ({
        field: key,
        value: r.label,
        fact:
          r.label +
          " · " +
          (key === "rep"
            ? r.cycle.toFixed(1) + " days average"
            : key === "reason"
              ? r.n + " losses"
              : r.wins + " wins / " + r.known + " closures"),
      }));
    }
  }
  return {
    applied: f,
    mode: "Local rules · fictional data",
    context: q,
    cutoff: f.as_of,
    rows: findings,
    note: findings.length
      ? note
      : "No matches or unsupported question. Try inactivity, channels or quarters.",
  };
}
export async function query(path, options) {
  const d = await ready;
  const [route, search] = path.split("?"),
    body = JSON.parse(options?.body || "{}");
  const f = {
    ...Object.fromEntries(new URLSearchParams(search)),
    ...(body.filters ?? body),
  };
  const cut = Date.parse(f.as_of || end);
  if (route === "/sources")
    return {
      history: [
        { id: d.india, is_demo: true },
        { id: d.original, is_demo: true },
      ],
      quality: {},
    };
  if (route === "/models") return d.models;
  if (route === "/forecast") {
    if (f.batch !== d.india || cut < Date.parse("2024-01-01"))
      return {
        unavailable:
          "Select India with at least twelve full months of history.",
      };
    if (cut >= Date.parse("2026-12-01")) return d.forecast;
    const month = iso(cut).slice(0, 7),
      history = d.forecast.history.filter((r) => r.month < month);
    const target = { ...d.forecast.history.find((r) => r.month === month) };
    for (const k of ["sources", "actual", "from_open"]) delete target[k];
    const tested = history.filter((r) => "expected" in r),
      metrics = {};
    for (const k of Object.keys(d.forecast.metrics)) {
      const errors = tested.map((r) => Math.abs(r.actual - r[k])),
        actual = sum(tested.map((r) => r.actual));
      metrics[k] = tested.length
        ? {
            mae: avg(errors),
            rmse: Math.sqrt(avg(errors.map((x) => x * x))),
            wape: actual ? sum(errors) / actual : null,
          }
        : null;
    }
    return { history, forecast: target, metrics, evaluated: tested.length };
  }
  const [, , id, op] = route.split("/"),
    deal = deals.get(id);
  if (op === "timeline") {
    const { events, state, refs } = visible(deal, cut);
    return {
      opportunity_id: id,
      as_of: f.as_of,
      state,
      is_demo: true,
      supporting_event_ids: refs,
      unavailable: Object.keys(state).filter((k) => !refs[k]),
      events: events.map(({ t, r, ...e }) => ({
        ...e,
        occurred_at: iso(t),
        recorded_at: iso(r),
      })),
    };
  }
  if (op === "prediction")
    return id === "IN00003" && cut >= Date.parse(d.example.at)
      ? d.example
      : {
          unavailable:
            "The public example covers IN00003 from its day-14 snapshot. Other scores require local artifacts.",
        };
  if (op === "reviews") return [];
  const rows = filter(population(deal?.batch || f.batch, cut), f);
  if (op === "comparison" || op === "analyst") {
    const own = rows.find((r) => r.id === id);
    const peers = rows
      .filter(
        (r) =>
          own &&
          r !== own &&
          Math.abs(r.amount - own.amount) * 10 <= own.amount,
      )
      .sort(
        (a, b) => Number(b.outcome === "won") - Number(a.outcome === "won"),
      );
    const { known, wins } = stats(peers, "");
    if (op === "comparison")
      return {
        members: page(peers, f),
        size: peers.length,
        known,
        wins,
        rate: known >= 2 ? wins / known : null,
      };
    const findings = [];
    if (own) {
      if (["peers", "comparison"].includes(f.focus)) {
        for (const peer of peers
          .filter((r) => f.focus === "comparison" || r.outcome === "won")
          .slice(0, 4))
          findings.push({
            source: peer.id,
            type: "comparison",
            fact: peer.name + " · " + (peer.outcome || "unresolved"),
            interpretation: "Same batch, within 10% of visible amount.",
          });
      } else if (f.focus === "prediction") {
        if (id === "IN00003" && cut >= Date.parse(d.example.at))
          for (const v of d.example.factors.slice(0, 4))
            findings.push({
              source: v.source,
              fact: v.key + " · " + (v.delta * 100).toFixed(2) + " pp",
              interpretation: "Ordered model contribution.",
            });
      } else
        for (const e of own.events) {
          if (f.focus === "before" && e.stage === "Proposal") break;
          if (
            f.focus === "warnings" &&
            e.r - e.t < day &&
            !/budget|terms|discount|price/i.test(e.detail)
          )
            continue;
          if (f.focus === "changes" && !e.stage && !e.amount_inr) continue;
          findings.push({
            source: e.id,
            fact: e.detail,
            interpretation:
              e.r - e.t >= day
                ? "Recorded at least a day later."
                : "Documented observation.",
          });
        }
    }
    return {
      as_of: f.as_of,
      mode: "Local rules",
      findings,
      missing: findings.length
        ? ""
        : "No matching visible records in this demo.",
    };
  }
  if (route === "/ask") return ask(d, rows, f, body, cut);
  if (route === "/opportunities")
    return {
      items: page(rows, f),
      total: rows.length,
      stages: [...new Set(population(f.batch, cut).map((r) => r.stage))],
    };
  if (route === "/movement") {
    const counts = new Map();
    for (const r of rows) {
      let previous;
      for (const e of r.events)
        if (e.stage) {
          if (previous && previous !== e.stage) {
            const key = previous + "|" + e.stage;
            counts.set(key, (counts.get(key) || 0) + 1);
          }
          previous = e.stage;
        }
    }
    return [...counts].map(([k, n]) => ({
      previous: k.split("|")[0],
      stage: k.split("|")[1],
      n,
    }));
  }
  if (route === "/metrics") {
    if (f.records === "true")
      return page(order(rows, f.sort || "opened", f.descending !== false), f);
    return {
      total: [stats(rows, "All")],
      ...Object.fromEntries(
        [...groups, "aging"].map((k) => [k, aggregate(rows, k)]),
      ),
    };
  }
  if (route === "/actions") {
    const list = rows
      .filter((r) => !r.outcome)
      .map((r) => ({
        ...r,
        priority:
          (r.idle >= f.days ? 20 + (r.stage === "Proposal" ? 10 : 0) : 0) +
          (r.missing ? 5 : 0),
      }))
      .filter((r) =>
        f.view === "Proposal"
          ? r.stage === "Proposal" && r.idle >= f.days
          : f.view === "Changes"
            ? cut - r.changed <= 7 * day
            : f.view === "Missing"
              ? r.missing || !r.authority || r.authority === "No"
              : true,
      );
    return page(
      order(
        list,
        f.order === "Value"
          ? "amount"
          : f.order === "Inactivity"
            ? "idle"
            : "priority",
      ),
      f,
    );
  }
  throw Error("This operation requires the local edition.");
}
