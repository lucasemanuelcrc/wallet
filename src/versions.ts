export type Row = Record<string, unknown>
export type Version = { at: string; old_row: Row }
export type Change = { field: string; before: unknown; after: unknown }

/**
 * Turns the stored previous rows (oldest first) and the current one into what changed each time, newest first.
 * Changes to columns that are not listed are left out.
 */
export function changes(versions: Version[], current: Row, fields: string[]) {
  return versions
    .map((version, i) => {
      const next = versions[i + 1]?.old_row ?? current
      const changed = fields
        .filter((field) => (version.old_row[field] ?? null) !== (next[field] ?? null))
        .map((field): Change => ({ field, before: version.old_row[field] ?? null, after: next[field] ?? null }))
      return { at: version.at, changed }
    })
    .filter((v) => v.changed.length > 0)
    .reverse()
}
