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
