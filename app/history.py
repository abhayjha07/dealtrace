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
    return sa.text(f"""
        select opportunity_id as id, is_demo, {', '.join(columns)}
        from deal_events where occurred_at <= :cutoff and recorded_at <= :cutoff
        group by opportunity_id, is_demo
    """).bindparams(cutoff=cutoff).columns(
        id=sa.Text, is_demo=sa.Boolean, name=sa.Text, amount_inr=sa.Numeric,
        stage=sa.Text, outcome=sa.Text, amount_source=sa.Text, outcome_source=sa.Text
    ).cte("visible")
