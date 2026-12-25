import DotGrid from "./bits/DotGrid";

export function RevenueField() {
  return (
    <div className="revenue-field" aria-hidden="true">
      <DotGrid
        dotSize={3}
        gap={13}
        baseColor="#4380ba"
        activeColor="#06ad94"
        proximity={105}
        strength={0.65}
        dpr={1}
        clickShock={false}
      />
    </div>
  );
}
