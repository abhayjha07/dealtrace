export const INDIA =
    "d225d7f77358f30899dafbdf40b2ed5f50d3d64d533fb0912c970017352ce8bd",
  DEMO = "70bb0338bf012791539360b5368a66b81498c615a71109894757b23d59e61105";

export type Sources = {
  history: {
    id: string;
    imported_at: string;
    is_demo: boolean;
    events: number;
    deals: number;
  }[];
  quality: Record<
    string,
    {
      license: string;
      rows: number;
      duplicates: number;
      sha: string;
      missing: Record<string, number>;
    }
  >;
};

export function label(id: string) {
  return id === INDIA
    ? "India · Generated"
    : id === DEMO
      ? "Original · Fictional"
      : "Import · " + id.slice(0, 8);
}
