import sqlalchemy as sa

INDIA = "d225d7f77358f30899dafbdf40b2ed5f50d3d64d533fb0912c970017352ce8bd"
DEMO = "70bb0338bf012791539360b5368a66b81498c615a71109894757b23d59e61105"
VISIBLE = "occurred_at <= :cutoff and recorded_at <= :cutoff"


# Each observation survives until replaced by another non-null observation.
# Ordering mirrors the timeline replay, reversed to take the newest first.
def snapshots(cutoff, batch=None):
    columns = []
    for key, expression, condition in [
        ("name", "name", "name is not null"),
        ("amount_inr", "amount_inr", "amount_inr is not null"),
        ("stage", "stage", "stage is not null"),
        ("outcome", "kind", "kind in ('won','lost')"),
        ("amount_source", "id", "amount_inr is not null"),
        ("outcome_source", "id", "kind in ('won','lost')"),
    ]:
        columns.append(f"""(array_agg({expression} order by occurred_at desc,
            recorded_at desc, id desc) filter (where {condition}))[1] as {key}""")
    return (
        sa.text(f"""
        select opportunity_id as id, is_demo,batch_id, {", ".join(columns)}
        from deal_events where {VISIBLE} {"and batch_id=:batch" if batch else "and batch_id<>:batch"}
        group by opportunity_id, is_demo,batch_id
    """)
        .bindparams(cutoff=cutoff, batch=batch or INDIA)
        .columns(
            id=sa.Text,
            is_demo=sa.Boolean,
            batch_id=sa.Text,
            name=sa.Text,
            amount_inr=sa.Numeric,
            stage=sa.Text,
            outcome=sa.Text,
            amount_source=sa.Text,
            outcome_source=sa.Text,
        )
        .cte("visible")
    )


def compare(conn, deal_id, cutoff, page=1, size=None):
    batch = conn.scalar(
        sa.text(
            f"select batch_id from deal_events where opportunity_id=:id and {VISIBLE} limit 1"
        ),
        {"id": deal_id, "cutoff": cutoff},
    )
    if not batch:
        return {
            "as_of": cutoff,
            "members": [],
            "size": 0,
            "known": 0,
            "wins": 0,
            "rate": None,
        }
    visible = snapshots(cutoff, batch)
    target = visible.alias("target")
    v, t = visible.c, target.c
    query = (
        sa.select(visible)
        .join_from(visible, target, v.batch_id == t.batch_id)
        .where(
            t.id == deal_id,
            v.id != t.id,
            v.amount_inr * 10 >= t.amount_inr * 9,
            v.amount_inr * 10 <= t.amount_inr * 11,
        )
        .order_by((v.outcome == "won").desc().nulls_last(), v.id)
    )
    counts = [
        sa.func.count().over().label("_n"),
        sa.func.count(v.outcome).over().label("_known"),
        sa.func.count().filter(v.outcome == "won").over().label("_wins"),
    ]
    query = query.add_columns(*counts)
    if size:
        query = query.limit(size).offset((page - 1) * size)
    members = []
    n = known = wins = 0
    for r in conn.execute(query).mappings():
        row = dict(r)
        n, known, wins = [row.pop(k) for k in ("_n", "_known", "_wins")]
        del row["batch_id"]
        row["amount_inr"] = str(row["amount_inr"])
        members.append(row)
    if size and page > 1 and not members:
        summary = compare(conn, deal_id, cutoff, size=1)
        return dict(summary, members=[])
    return {
        "as_of": cutoff,
        "members": members,
        "size": n,
        "known": known,
        "wins": wins,
        "rate": wins / known if known >= 2 else None,
    }
