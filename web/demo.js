// Offline adapter for the public teaching edition. No network writes or provider calls.
const day = 86400000;
const iso = (t) => new Date(t).toISOString();
const end = "2026-12-15T00:00:00Z";
const groups =
  "industry product rep team region channel stage outcome month quarter band age reason cycle_bucket".split(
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
    deals.get(key).events.push({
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
      size: null,
      budget,
      authority,
      competition,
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
    const closedEvent = events.findLast(
      (e) => e.kind === "won" || e.kind === "lost",
    );
    const changed = events.findLast((e) => e.stage)?.t;
    const opened = iso(first.t),
      age = changed != null ? (cut - changed) / day : null;
    const cycleDays = closedEvent ? (closedEvent.t - first.t) / day : null;
    rows.push({
      ...state,
      ...deal.profile,
      id: deal.id,
      is_demo: true,
      events,
      entries: events.length,
      amount,
      opened,
      touched: iso(latest.t),
      changed,
      amount_source: refs.amount_inr,
      outcome_source: refs.outcome,
      cycle: cycleDays,
      cycle_bucket:
        cycleDays == null
          ? null
          : cycleDays <= 30
            ? "1 · 0–30d"
            : cycleDays <= 60
              ? "2 · 31–60d"
              : cycleDays <= 90
                ? "3 · 61–90d"
                : cycleDays <= 120
                  ? "4 · 91–120d"
                  : "5 · 121d+",
      reason: state.outcome === "lost" ? closedEvent?.detail ?? null : null,
      idle: Math.floor((cut - latest.t) / day),
      month: opened.slice(0, 7),
      quarter:
        opened.slice(0, 4) +
        "-Q" +
        (1 + Math.floor(new Date(first.t).getUTCMonth() / 3)),
      band:
        amount == null
          ? null
          : amount < 500000
            ? "1 · Under 5L"
            : amount < 1500000
              ? "2 · 5–15L"
              : amount < 3000000
                ? "3 · 15–30L"
                : "4 · 30L+",
      age: state.outcome
        ? "Closed"
        : age == null
          ? null
          : age < 14
            ? "00–13d"
            : age < 30
              ? "14–29d"
              : "30d+",
      missing:
        amount == null ||
        state.stage == null ||
        state.name == null ||
        Boolean(deal.profile?.missing),
    });
  }
  last = { batch, cut, rows };
  return rows;
}
function filter(rows, f) {
  return rows.filter(
    (r) =>
      groups.every((k) => {
        if (!f[k]) return true;
        if (k === "outcome" && f[k] === "open") return !r.outcome;
        if (k === "outcome" && f[k] === "closed") return Boolean(r.outcome);
        return f[k] === (r[k] ?? "Unknown");
      }) &&
      (!f.q ||
        (r.id + " " + (r.name || ""))
          .toLowerCase()
          .includes(f.q.toLowerCase())) &&
      (!f.minimum || (r.amount != null && r.amount >= Number(f.minimum))) &&
      (f.maximum == null ||
        f.maximum === "" ||
        (r.amount != null && r.amount <= Number(f.maximum))) &&
      (!f.start || r.opened.slice(0, 10) >= f.start) &&
      (!f.end || r.opened.slice(0, 10) <= f.end) &&
      (!f.stalled || (!r.outcome && r.idle >= (f.days || 14))) &&
      (!f.incomplete || r.missing),
  );
}
const sum = (a) => a.reduce((s, x) => s + x, 0);
const avg = (a) => (a.length ? sum(a) / a.length : null);
function median(a) {
  const b = [...a].sort((x, y) => x - y);
  return b.length
    ? (b[Math.floor(b.length / 2)] + b[Math.floor((b.length - 1) / 2)]) / 2
    : null;
}
function stats(a, label) {
  const closed = a.filter((r) => r.outcome),
    won = closed
      .filter((r) => r.outcome === "won" && r.amount != null)
      .map((r) => r.amount),
    wonCount = closed.filter((r) => r.outcome === "won").length,
    pending = a.filter((r) => !r.outcome),
    pendingAmounts = pending
      .filter((r) => r.amount != null)
      .map((r) => r.amount),
    values = a.filter((r) => r.amount != null).map((r) => r.amount),
    cycles = closed.filter((r) => r.cycle != null).map((r) => r.cycle);
  return {
    label,
    n: a.length,
    known: closed.length,
    wins: wonCount,
    revenue: wonCount === 0 ? 0 : won.length ? sum(won) : null,
    closed_value:closed.some(r=>r.amount!=null)?sum(closed.map(r=>Number(r.amount))):null,
    pipeline: values.length ? sum(values) : null,
    active:
      pending.length === 0
        ? 0
        : pendingAmounts.length
          ? sum(pendingAmounts)
          : null,
    median: median(values),
    average: avg(values),
    biggest: won.length ? Math.max(...won) : null,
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
      key === "aging"
        ? (r.stage ?? "Unknown") + " · " + (r.age ?? "Unknown")
        : (r[key] ?? "Unknown");
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(r);
  }
  return [...buckets.keys()].sort().map((k) => stats(buckets.get(k), k));
}
function order(rows, key, desc = true) {
  return [...rows].sort((a, b) => {
    const av = a[key],
      bv = b[key];
    if (av == null && bv == null) return a.id.localeCompare(b.id);
    if (av == null) return 1;
    if (bv == null) return -1;
    return av === bv
      ? a.id.localeCompare(b.id)
      : (av > bv ? 1 : -1) * (desc ? -1 : 1);
  });
}
function page(rows, f) {
  const size = +(f.page_size ?? f.size) || 25;
  const offset = ((+f.page || 1) - 1) * size;
  return rows
    .slice(offset, offset + size)
    .map((r) => ({ ...r, total: rows.length, events: undefined }));
}
function ask(d, rows, f, body, cut) {
  let q = body.question.toLowerCase();
  if (/what about|instead|those|these|their|support|sources|records behind|same|and for/.test(q))
    q = (body.previous || "") + " " + q;
  for (const [field, opts] of [
    ["region", ["North", "South", "East", "West"]],
    ["channel", ["Partner", "Referral", "Outbound", "Inbound", "Events"]],
    [
      "industry",
      ["Retail", "Healthcare", "Logistics", "Manufacturing", "Technology", "Energy"],
    ],
  ]) {
    for (const opt of opts) {
      if (new RegExp("\\b" + opt.toLowerCase() + "\\b").test(q)) {
        rows = rows.filter((r) => r[field] === opt);
        f[field] = opt;
      }
    }
  }
  let note = "Opening cohorts · click a finding to inspect records",
    findings = [],
    tool = "unknown";
  if (/inactiv|idle|stall|attention|incomplete|missing/.test(q)) {
    const isMissing = /incomplete|missing/.test(q);
    tool = isMissing ? "missing" : "idle";
    const days = Number(q.match(/(\d+)\s*[- ]?days?/)?.[1] || 14);
    const matches = order(
      rows.filter((r) =>
        isMissing ? r.missing : !r.outcome && r.idle >= days,
      ),
      "idle",
    );
    findings = matches.slice(0, 25).map((r) => ({
      id: r.id,
      field: "id",
      value: r.id,
      metric: r.idle,
      fact: (r.name || r.id) + " · " + r.idle + " days since activity",
    }));
    note =
      matches.length +
      " matches · up to 25 shown. " +
      (isMissing
        ? "Missing observed fields."
        : `No recorded close and at least ${days} days since activity.`);
  } else if (
    q.includes("forecast") &&
    f.batch === d.india &&
    cut >= Date.parse("2026-12-01")
  ) {
    tool = "forecast";
    const a = d.forecast.forecast;
    findings = [
      {
        field: "forecast",
        value: a.month,
        metric: a.expected,
        fact: `${a.month} · ₹${Math.round(a.expected).toLocaleString("en-IN")} estimate. Pipeline ₹${Math.round(a.pipeline).toLocaleString("en-IN")} × ${(100 * a.weight).toFixed(2)}% contributes ₹${Math.round(a.weighted / 2).toLocaleString("en-IN")}. Three-month average contributes ₹${Math.round(a.moving / 2).toLocaleString("en-IN")}.`,
      },
    ];
    note = "Whole generated batch. Equal-weight components, no additional filters.";
  } else if (q.includes("since last month")) {
    tool = "movement";
    const dt = new Date(cut);
    const startPrev = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() - 1, 1);
    const beforeRows = filter(population(f.batch, startPrev - 1), f).filter(
      (r) => !r.outcome,
    );
    const afterRows = rows.filter((r) => !r.outcome);
    const beforeMap = new Map(
      beforeRows.map((r) => [r.id, `${r.stage || "unknown"}|${r.amount ?? ""}`]),
    );
    const afterMap = new Map(
      afterRows.map((r) => [r.id, `${r.stage || "unknown"}|${r.amount ?? ""}`]),
    );
    const allIds = [...new Set([...beforeMap.keys(), ...afterMap.keys()])].sort();
    const changed = allIds.filter((id) => beforeMap.get(id) !== afterMap.get(id));
    const fmt = (map, id) => {
      const val = map.get(id);
      if (!val) return "outside open set";
      const [st, amt] = val.split("|");
      return `${st} · ${amt ? "₹" + Number(amt).toLocaleString("en-IN") : "unknown value"}`;
    };
    findings = changed.slice(0, 25).map((id) => ({
      id,
      field: "id",
      value: id,
      fact: `${fmt(beforeMap, id)} → ${fmt(afterMap, id)}`,
    }));
    note = `${changed.length} changes to open membership, stage or value since ${iso(startPrev).slice(0, 10)}. First 25 by ID.`;
  } else if (q.includes("industr")) {
    tool = "industry";
    const byIndQ = new Map();
    for (const r of rows) {
      if (!r.industry || !r.outcome) continue;
      const k = r.industry + "|" + r.quarter;
      if (!byIndQ.has(k))
        byIndQ.set(k, { industry: r.industry, quarter: r.quarter, n: 0, wins: 0 });
      const b = byIndQ.get(k);
      b.n++;
      if (r.outcome === "won") b.wins++;
    }
    const sorted = [...byIndQ.values()].sort((a, b) =>
      a.quarter.localeCompare(b.quarter),
    );
    const prev = new Map();
    const declines = [];
    for (const cur of sorted) {
      const old = prev.get(cur.industry);
      if (
        old &&
        Math.min(cur.n, old.n) >= 2 &&
        cur.wins * old.n < old.wins * cur.n
      ) {
        declines.push({
          field: "industry",
          value: cur.industry,
          decline: old.wins / old.n - cur.wins / cur.n,
          metric: +((100 * (cur.wins / cur.n - old.wins / old.n))).toFixed(1),
          fact: `${cur.industry} · ${old.quarter} ${old.wins}/${old.n} → ${cur.quarter} ${cur.wins}/${cur.n}`,
        });
      }
      prev.set(cur.industry, cur);
    }
    declines.sort((a, b) => b.decline - a.decline);
    findings = declines;
    note =
      "Declining wins / known closures across successive observed opening quarters.";
  } else if (/largest|biggest|top deals|highest value/.test(q)) {
    tool = "top_deals";
    const top = order(rows, "amount", true).slice(0, 10);
    findings = top.map((r) => ({
      id: r.id,
      field: "id",
      value: r.id,
      metric: r.amount || 0,
      fact: `${r.name || r.id} · ${r.amount != null ? "₹" + Number(r.amount).toLocaleString("en-IN") : "Unavailable"} · ${r.stage || "Unknown"}`,
    }));
    note = `Top ${top.length} opportunities by observed INR amount within current scope.`;
  } else if (/win rate|revenue|overview|open pipeline|pipeline summary/.test(q)) {
    tool = "pipeline_summary";
    const t = stats(rows, "All");
    const wr = t.known ? ((100 * t.wins) / t.known).toFixed(1) + "%" : "—";
    findings = [
      {
        field: "outcome",
        value: "open",
        metric: t.active || 0,
        fact: `Open pipeline · ₹${Math.round(t.active || 0).toLocaleString("en-IN")} across ${t.n - t.known} unresolved deals`,
      },
      {
        field: "outcome",
        value: "won",
        metric: t.revenue || 0,
        fact: `Closed won revenue · ₹${Math.round(t.revenue || 0).toLocaleString("en-IN")} (${t.wins} wins / ${t.known} closures, ${wr} win rate)`,
      },
      {
        field: "stalled",
        value: "true",
        metric: t.stalled,
        fact: `Stalled deals (14d+ idle) · ${t.stalled} unresolved opportunities`,
      },
    ];
    note = `Snapshot across ${t.n.toLocaleString()} observed opportunities.`;
  } else if (/cycle|duration|how long/.test(q) && !q.includes("product") && !q.includes("rep")) {
    tool = "cycle";
    const t = stats(rows, "All");
    findings = aggregate(rows, "cycle_bucket")
      .filter((r) => r.label !== "Unknown")
      .map((r) => ({
        field: "cycle_bucket",
        value: r.label,
        metric: r.n,
        fact: `${r.label} · ${r.n} closed deals · ${r.wins} wins`,
      }));
    note = `Sales cycle distribution across closed deals (median ${t.median_cycle != null ? Math.round(t.median_cycle) + "d" : "Unavailable"}, mean ${t.cycle != null ? t.cycle.toFixed(1) + "d" : "Unavailable"}).`;
  } else {
    const key = q.includes("channel")
      ? "channel"
      : q.includes("quarter")
        ? "quarter"
        : q.includes("product")
          ? "product"
          : q.includes("rep")
            ? "rep"
            : q.includes("lost") || q.includes("loss")
              ? "reason"
              : q.includes("stage") || q.includes("funnel")
                ? "stage"
                : null;
    if (key) {
      tool = key;
      let data = aggregate(rows, key).filter((r) => r.label !== "Unknown");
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
          .filter((r) => r.known >= 3 && (q.includes("long") ? r.cycle > mean : true))
          .sort((a, b) => (b.cycle || 0) - (a.cycle || 0));
      }
      if (key === "product") {
        data = data
          .filter((r) => r.known)
          .sort((a, b) => (b.cycle || 0) - (a.cycle || 0));
      }
      if (key === "channel") {
        data = data
          .filter((r) => r.known)
          .sort((a, b) => b.wins / b.known - a.wins / a.known);
      }
      findings = data.map((r) => ({
        field: key,
        value: r.label,
        metric:
          key === "rep" || key === "product"
            ? +(r.cycle || 0).toFixed(1)
            : key === "channel"
              ? +((100 * r.wins) / r.known).toFixed(1)
              : key === "reason"
                ? r.n
                : key === "stage"
                  ? r.active || r.pipeline || 0
                  : r.revenue || 0,
        fact:
          r.label +
          " · " +
          (key === "rep" || key === "product"
            ? r.cycle.toFixed(1) + " days average · " + r.known + " closures"
            : key === "channel"
              ? r.wins +
                "/" +
                r.known +
                " wins (" +
                ((100 * r.wins) / r.known).toFixed(1) +
                "%)"
              : key === "reason"
                ? r.n + " losses"
                : key === "stage"
                  ? r.n + " deals · ₹" + Math.round(r.active || 0).toLocaleString("en-IN") + " open"
                  : r.n + " opened · " + r.known + " closed · " + r.wins + " wins · ₹" + Math.round(r.revenue || 0).toLocaleString("en-IN")),
      }));
    }
  }
  return {
    applied: f,
    tool,
    mode: "Local rules · fictional data (deterministic browser query)",
    context: q,
    cutoff: f.as_of,
    rows: findings,
    note: findings.length
      ? note
      : "No supported findings for this scope. Try inactivity thresholds, channel conversion, sales cycle, top deals, or pipeline changes.",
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
      history:[d.india,d.original].map(id=>{
const group=[...deals.values()].filter(deal=>deal.batch===id)
return {id,is_demo:true,deals:group.length,events:group.reduce((n,row)=>n+row.events.length,0)}
}),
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
 if(!deal||(f.batch&&deal.batch!==f.batch)) throw Error("No visible evidence in this dataset.")
    const { events, state, refs } = visible(deal, cut);
    const showProfile =
      deal.profile && events.some((e) => e.id === deal.id + "-0");
    return {
      opportunity_id: id,
      as_of: f.as_of,
      state,
      profile: showProfile ? deal.profile : null,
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
          own.amount != null &&
          r.amount != null &&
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
    const days = +(f.days || 14);
    const list = rows
      .filter((r) => !r.outcome)
      .map((r) => ({
        ...r,
        priority:
          (r.idle >= days ? 20 + (r.stage === "Proposal" ? 10 : 0) : 0) +
          (r.missing ? 5 : 0),
      }))
      .filter((r) =>
        f.view === "Proposal"
          ? r.stage === "Proposal" && r.idle >= days
          : f.view === "Stalled"
            ? r.idle >= days
            : f.view === "Changes"
              ? r.changed != null && cut - r.changed <= 7 * day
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
