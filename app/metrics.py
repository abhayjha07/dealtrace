"""A single event-time population for charts, business questions and drill-through."""

from datetime import date
from typing import Literal

import sqlalchemy as sa
from pydantic import AwareDatetime, BaseModel, Field, model_validator

from .history import INDIA, VISIBLE

DIMS = ("industry", "product", "team", "rep", "region", "channel", "stage")
GROUPS = (*DIMS, "month", "quarter", "band", "age", "reason", "outcome", "cycle_bucket")


class Filters(BaseModel):
    batch: str = INDIA
    as_of: AwareDatetime
    start: date | None = None
    end: date | None = None
    industry: str = ""
    product: str = ""
    team: str = ""
    rep: str = ""
    region: str = ""
    channel: str = ""
    stage: str = ""
    outcome: str = ""
    month: str = ""
    quarter: str = ""
    band: str = ""
    age: str = ""
    reason: str = ""
    cycle_bucket: str = ""
    minimum: float = Field(0, ge=0, allow_inf_nan=False)
    maximum: float | None = Field(None, ge=0, allow_inf_nan=False)
    q: str = ""
    page: int = Field(1, ge=1, le=100000)
    page_size: int = Field(25, ge=1, le=100)
    sort: Literal["amount", "opened", "idle", "name", "stage", "id"] = "opened"
    descending: bool = True
    days: int = Field(14, ge=1, le=3650)
    stalled: bool = False
    incomplete: bool = False

    @model_validator(mode="after")
    def check_ranges(self):
        if self.start and self.end and self.start > self.end:
            raise ValueError("Start date must precede or equal end date.")
        if self.maximum is not None and self.maximum < self.minimum:
            raise ValueError("Maximum amount must be at least minimum amount.")
        return self


def population(f):
    # Identifiers come only from the fixed dimension list and validated sort enum.
    where = ["true"]
    params = f.model_dump()
    params.update(cutoff=f.as_of, skip=(f.page - 1) * f.page_size)
    for key in GROUPS:
        if params[key]:
            if key == "outcome" and params[key] == "open":
                where.append("outcome is null")
            elif key == "outcome" and params[key] == "closed":
                where.append("outcome is not null")
            else:
                where.append(f"coalesce({key},'Unknown')=:{key}")
    if f.start:
        where.append("opened::date >= :start")
    if f.end:
        where.append("opened::date <= :end")
    if f.minimum:
        where.append("amount >= :minimum")
    if f.maximum is not None:
        where.append("amount <= :maximum")
    if f.q:
        where.append("position(lower(:q) in lower(concat(id,' ',name)))>0")
    if f.stalled:
        where.append("idle>=:days and outcome is null")
    if f.incomplete:
        where.append("missing")
    sql = f"""
    with observations as (
    select opportunity_id id,min(occurred_at) opened,max(occurred_at) touched,(array_agg(id order by occurred_at,recorded_at,id))[1] first_id,
        max(occurred_at) filter(where stage is not null) changed,
        max(occurred_at) filter(where kind in ('won','lost')) closed,
        max(kind) filter(where kind in ('won','lost')) outcome,
        max(detail) filter(where kind='lost') reason,
        (array_agg(name order by occurred_at desc,recorded_at desc,id desc) filter(where name is not null))[1] name,
        (array_agg(stage order by occurred_at desc,recorded_at desc,id desc) filter(where stage is not null))[1] stage,
        (array_agg(amount_inr order by occurred_at desc,recorded_at desc,id desc) filter(where amount_inr is not null))[1] amount,
        count(*) entries
    from deal_events where batch_id=:batch and {VISIBLE} group by opportunity_id),
    base as (
    select o.*,p.industry,p.product,p.rep,p.region,p.channel,p.team,p.authority,
    to_char(opened,'YYYY-MM') as month,to_char(opened,'YYYY-"Q"Q') as quarter,
    case when amount is null then null when amount<500000 then '1 · Under 5L' when amount<1500000 then '2 · 5–15L' when amount<3000000 then '3 · 15–30L' else '4 · 30L+' end band,
    case when closed is not null then 'Closed' when changed is null then null when :cutoff-changed<interval '14 days' then '00–13d' when :cutoff-changed<interval '30 days' then '14–29d' else '30d+' end age,
    floor(extract(epoch from (:cutoff-touched))/86400)::int idle,
    extract(epoch from (closed-opened))/86400 cycle,
    case when closed is null then null
        when extract(epoch from (closed-opened))/86400 <= 30 then '1 · 0–30d'
        when extract(epoch from (closed-opened))/86400 <= 60 then '2 · 31–60d'
        when extract(epoch from (closed-opened))/86400 <= 90 then '3 · 61–90d'
        when extract(epoch from (closed-opened))/86400 <= 120 then '4 · 91–120d'
        else '5 · 121d+' end cycle_bucket,
    amount is null or stage is null or name is null or (p.id is not null and (p.authority is null or p.budget is null or p.competition is null)) missing
    from observations o left join opening_profiles p on p.id=o.id
    and p.source_event=o.first_id),
    population as materialized (select * from base where {" and ".join(where)})
    """
    return sql, params


def statement(f, records=False):
    sql, params = population(f)
    if records:
        sql += f"""select *,count(*) over() total from population order by {f.sort} {"desc" if f.descending else "asc"} nulls last,id limit :page_size offset :skip"""
    else:
        labels = " ".join(f"when grouping({k})=0 then '{k}'" for k in GROUPS)
        keys = ",".join(GROUPS)
        sql += f"""select case when grouping(stage,age)=0 then 'aging' {labels} else 'total' end dimension,
        case when grouping(stage,age)=0 then concat(coalesce(stage,'Unknown'),' · ',coalesce(age,'Unknown')) else coalesce({keys},'Unknown') end label,count(*) n,
        count(*) filter(where outcome='won') wins,count(closed) known,
        count(*) filter(where outcome is null and idle>=:days) stalled,
        count(*) filter(where missing) missing,
        max(touched) latest,sum(amount) pipeline,sum(amount) filter(where outcome is not null) closed_value,case when count(*) filter(where outcome is null)=0 then 0 else sum(amount) filter(where outcome is null) end active,
        case when count(*) filter(where outcome='won')=0 then 0 else sum(amount) filter(where outcome='won') end revenue,
        max(amount) filter(where outcome='won') biggest,
        avg(amount) average,percentile_cont(.5) within group(order by amount) median,
        avg(cycle) cycle,percentile_cont(.5) within group(order by cycle) median_cycle
        from population group by grouping sets((),{keys},(stage,age)) order by dimension,label"""
    return sql, params


def measure(conn, f, records=False):
    conn.execute(sa.text("SET LOCAL TIME ZONE 'UTC'"))
    sql, params = statement(f, records)
    rows = [dict(r) for r in conn.execute(sa.text(sql), params).mappings()]
    if records:
        return rows
    result = {}
    for row in rows:
        key = row.pop("dimension")
        result.setdefault(key, []).append(row)
    return result


def movement(conn, f):
    conn.execute(sa.text("SET LOCAL TIME ZONE 'UTC'"))
    sql, params = population(f)
    sql += """, paths as (
        select e.opportunity_id, e.stage,lag(e.stage) over (partition by e.opportunity_id
        order by e.occurred_at,e.recorded_at,e.id) previous
        from deal_events e join population p on p.id=e.opportunity_id
        where e.stage is not null and e.occurred_at<=:cutoff and e.recorded_at<=:cutoff)
        select previous,stage,count(*) n from paths where previous is not null and previous<>stage
        group by previous,stage order by previous,stage"""
    return [dict(r) for r in conn.execute(sa.text(sql), params).mappings()]


def export_records(conn, filters):
    import csv
    from io import StringIO

    def safe(value):
        if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
            return "'" + value
        return value

    conn.execute(sa.text("SET LOCAL TIME ZONE 'UTC'"))
    sql, params = population(filters)
    sql += f"""select id,name,opened,touched,stage,outcome,amount as amount_inr,first_id
    from population order by {filters.sort} {"desc" if filters.descending else "asc"} nulls last,id"""
    result = conn.execute(sa.text(sql), params)
    out = StringIO()
    writer = csv.writer(out)
    writer.writerow(["batch", "as_of", *result.keys()])
    for row in result:
        writer.writerow([safe(filters.batch), filters.as_of, *(safe(x) for x in row)])
    return out.getvalue()
