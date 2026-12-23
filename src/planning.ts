import { explain, type Data } from './data'
import { ask, toast } from './feedback'
import { supabase } from './supabase'

export type CardProps = { data: Data; reload: () => Promise<unknown>; onError: (message: string) => void }

/** Planning has no money invariants, so its cards write their tables directly. */
export function planningActions(reload: () => Promise<unknown>, onError: (message: string) => void) {
  const save = async (request: PromiseLike<{ error: { message: string } | null }>) => {
    const { error: failure } = await request
    if (failure) throw new Error(failure.message)
    await reload()
  }
  const remove = async (title: string, warning: string, done: string, table: string, column: string, value: string) => {
    if (!(await ask(title, warning, 'Excluir'))) return
    onError('')
    try {
      await save(supabase.from(table).delete().eq(column, value))
      toast(done)
    } catch (e) {
      onError(explain(e))
    }
  }
  return { save, remove }
}

/** Goals and limits shown before "Ver todas", so the two cards stay alike. */
export const SHOWN = 3
