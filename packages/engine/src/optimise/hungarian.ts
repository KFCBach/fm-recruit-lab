/**
 * Hungarian algorithm (shortest augmenting paths with potentials), O(rows^2 * columns).
 * Gives every row its own column at the lowest total cost. Needs rows <= columns.
 * Returns the column for each row.
 */
export function minCostAssignment(cost: readonly (readonly number[])[]): number[] {
  const rows = cost.length;
  const cols = cost[0]?.length ?? 0;
  if (rows === 0) return [];
  if (rows > cols) throw new Error(`Assignment needs rows <= columns, got ${rows} x ${cols}`);
  // Row and column 0 are sentinels, so real indices are shifted by one.
  const rowPotential = new Float64Array(rows + 1);
  const colPotential = new Float64Array(cols + 1);
  const rowOfCol = new Int32Array(cols + 1);
  const previousCol = new Int32Array(cols + 1);

  for (let row = 1; row <= rows; row += 1) {
    rowOfCol[0] = row;
    let col = 0;
    const slack = new Float64Array(cols + 1).fill(Infinity);
    const visited = new Uint8Array(cols + 1);
    do {
      visited[col] = 1;
      const currentRow = rowOfCol[col]!;
      let delta = Infinity;
      let nextCol = 0;
      for (let j = 1; j <= cols; j += 1) {
        if (visited[j]) continue;
        const reduced = cost[currentRow - 1]![j - 1]! - rowPotential[currentRow]! - colPotential[j]!;
        if (reduced < slack[j]!) { slack[j] = reduced; previousCol[j] = col; }
        if (slack[j]! < delta) { delta = slack[j]!; nextCol = j; }
      }
      for (let j = 0; j <= cols; j += 1) {
        if (visited[j]) {
          rowPotential[rowOfCol[j]!]! += delta;
          colPotential[j]! -= delta;
        } else slack[j]! -= delta;
      }
      col = nextCol;
    } while (rowOfCol[col] !== 0);
    while (col !== 0) {
      const before = previousCol[col]!;
      rowOfCol[col] = rowOfCol[before]!;
      col = before;
    }
  }
  const result = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= cols; j += 1) if (rowOfCol[j]! > 0) result[rowOfCol[j]! - 1] = j - 1;
  return result;
}

export interface Assignment {
  /** Column for each row, or null when there were too few columns. */
  columns: (number | null)[];
  total: number;
}

/** Highest-total assignment. Missing columns are padded with zero-value places. */
export function maxValueAssignment(value: readonly (readonly number[])[]): Assignment {
  const cols = value[0]?.length ?? 0;
  const padding = new Array<number>(Math.max(0, value.length - cols)).fill(0);
  const picked = minCostAssignment(value.map((row) => [...row.map((v) => -v), ...padding]));
  const columns = picked.map((c) => (c < cols ? c : null));
  return { columns, total: columns.reduce<number>((sum, c, r) => sum + (c === null ? 0 : value[r]![c]!), 0) };
}
