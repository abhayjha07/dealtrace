import sqlalchemy as sa


# Each observation survives until replaced by another non-null observation.
# Ordering mirrors the timeline replay, reversed to take the newest first.
def snapshots(cutoff):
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
        select opportunity_id as id, is_demo, {", ".join(columns)}
        from deal_events where occurred_at <= :cutoff and recorded_at <= :cutoff
        group by opportunity_id, is_demo
    """)
        .bindparams(cutoff=cutoff)
        .columns(
            id=sa.Text,
            is_demo=sa.Boolean,
            name=sa.Text,
            amount_inr=sa.Numeric,
            stage=sa.Text,
            outcome=sa.Text,
            amount_source=sa.Text,
            outcome_source=sa.Text,
        )
        .cte("visible")
    )


def compare(conn, deal_id, cutoff):
    visible = snapshots(cutoff)
    target = visible.alias("target")
    v, t = visible.c, target.c
    query = (
        sa.select(visible)
        .join_from(visible, target, v.is_demo == t.is_demo)
        .where(
            t.id == deal_id,
            v.id != t.id,
            v.amount_inr * 10 >= t.amount_inr * 9,
            v.amount_inr * 10 <= t.amount_inr * 11,
        )
        .order_by(v.id)
    )
    members = [
        dict(row, amount_inr=str(row.amount_inr))
        for row in conn.execute(query).mappings()
    ]
    known = sum(bool(m["outcome"]) for m in members)
    wins = sum(m["outcome"] == "won" for m in members)
    return {
        "as_of": cutoff,
        "members": members,
        "size": len(members),
        "known": known,
        "wins": wins,
        "rate": wins / known if known >= 2 else None,
    }
