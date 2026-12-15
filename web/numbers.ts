export function growth(rows: { label: string; revenue: number | null }[]) {
  return rows.flatMap((r, i) => {
    const prev = rows[i - 1];
    if (!prev || !Number(prev.revenue) || r.revenue === null) return [];
    function ordinal(k: string) {
      return Number(k.slice(0, 4)) * 4 + Number(k.slice(-1));
    }
    return ordinal(r.label) - ordinal(prev.label) === 1
      ? [
          {
            label: r.label,
            change: +(
              (Number(r.revenue) / Number(prev.revenue) - 1) *
              100
            ).toFixed(1),
          },
        ]
      : [];
  });
}

export function csvCell(value: string | number) {
  const raw =
    typeof value === "number"
      ? String(value)
      : value.replace(/^[\s]*[=+@-]/, "'$&");
  return '"' + raw.replaceAll('"', '""') + '"';
}

// Cohorts group by first observed event, even when the win arrives later.
export function comparable<
  T extends { label: string; n: number; known: number },
>(rows: T[], at: string, start?: string, end?: string) {
  return rows.filter((r) => {
    if (!/^\d{4}-Q[1-4]$/.test(r.label) || !r.n || r.known / r.n < 0.8)
      return false;
    const year = Number(r.label.slice(0, 4)),
      month = 3 * Number(r.label.at(-1));
    return (
      Date.UTC(year, month, 1) <= Date.parse(at) &&
      (!start || Date.parse(start) <= Date.UTC(year, month - 3, 1)) &&
      (!end || Date.parse(end) >= Date.UTC(year, month, 0))
    );
  });
}
export function quarterDelta(
  rows: {
    label: string;
    revenue: number | null;
    known: number;
    wins: number;
  }[],
) {
  const curr = rows.at(-1),
    prev = rows.at(-2);
  if (!curr || !prev || !prev.known || !curr.known) return null;
  const index = (label: string) =>
    Number(label.slice(0, 4)) * 4 + Number(label.at(-1));
  if (index(curr.label) - index(prev.label) !== 1) return null;
  return {
    curr: curr.label,
    prev: prev.label,
    revDelta:
      prev.revenue && curr.revenue != null
        ? (curr.revenue / prev.revenue - 1) * 100
        : null,
    wrDelta: 100 * (curr.wins / curr.known - prev.wins / prev.known),
  };
}
