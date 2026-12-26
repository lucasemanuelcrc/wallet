import { AltArrowDownBoldIcon, InfoCircleBoldDuotoneIcon, ShieldKeyholeBoldDuotoneIcon, TagBoldDuotoneIcon, TuningSquare2BoldDuotoneIcon } from '@solar-icons/react'
import { useRef, useState, type ReactNode } from 'react'
import { removePhoto, savePhoto } from './avatar'
import { Captcha } from './Captcha'
import { CardHead } from './CardHead'
import { categoryIcon } from './categoryIcons'
import { call, explain, lockedCategories, type Data } from './data'
import { ask, toast } from './feedback'
import { BudgetForm } from './MonthBudget'
import { formatCents } from './money'
import { PasswordField } from './PasswordField'
import { captchaToken, supabase } from './supabase'
import { Menu, Modal, NameField, Prumo, Signature, StashLink, text } from './ui'

type Props = { data: Data; reload: () => Promise<unknown>; userId: string; name: string; email: string; photo: string }

type SectionProps = { Icon: typeof TagBoldDuotoneIcon; tone: 'cyan' | 'blue' | 'yellow'; title: ReactNode; subtitle: string; children: ReactNode }

/** Closed until tapped, so the screen stays short. */
function Section({ children, ...head }: SectionProps) {
  return (
    <details className="panel section">
      <summary>
        <CardHead {...head}><AltArrowDownBoldIcon size={18} className="chevron" aria-hidden="true" /></CardHead>
      </summary>
      {children}
    </details>
  )
}

async function changePassword(form: FormData, email: string) {
  // asked again so an open, unattended session is not enough to take the account
  const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: String(form.get('current')), options: { captchaToken: captchaToken(form) } })
  if (wrong) throw new Error(wrong.code === 'invalid_credentials' ? 'WRONG_PASSWORD' : wrong.code ?? wrong.message)
  // current_password is what Supabase itself checks when "Require current password" is on
  const { error } = await supabase.auth.updateUser({ password: String(form.get('password')), current_password: String(form.get('current')) })
  if (error) throw new Error(error.code ?? error.message)
}

export function SettingsPage({ data, reload, userId, name, email, photo }: Props) {
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [attempt, setAttempt] = useState(0) // a captcha answer is good for one request
  const picker = useRef<HTMLInputElement>(null)

  const changePhoto = async (change: () => Promise<unknown>, done: string) => {
    setError('')
    setSending(true)
    try {
      await change()
      toast(done)
    } catch (e) {
      setError(explain(e))
    } finally {
      setSending(false)
    }
  }

  const askRemovePhoto = async () => {
    if (await ask('Remover a foto?', 'O perfil volta a mostrar sua inicial.', 'Remover')) await changePhoto(() => removePhoto(userId), 'Foto removida.')
  }

  const save = async (from: string | null, to: string | null) => {
    await call('save_category', { p_old: from, p_new: to })
    await reload()
  }
  const remove = async (category: string) => {
    if (!(await ask(`Excluir ${category}?`, 'O que usa essa categoria passa para “Outros”, e o limite dela é apagado.', 'Excluir'))) return
    setError('')
    try {
      await save(category, null)
      toast('Categoria excluída.')
    } catch (e) {
      setError(explain(e))
    }
  }

  const leaveAll = async () => {
    if (!(await ask('Sair de todos os aparelhos?', 'Este aqui também sai, e será preciso entrar de novo.', 'Sair de todos'))) return
    const { error: failure } = await supabase.auth.signOut()
    if (failure) setError(explain(failure))
  }

  return (
    <>
      <div className="settings">
        <header className="page-head">
          <h1>Configurações</h1>
        </header>
        {error && <p className="panel notice error" role="alert">{error}</p>}

        <section className="panel profile">
          {photo ? <img className="avatar" src={photo} alt="Sua foto" width="256" height="256" /> : <span className="avatar" aria-hidden="true">{(name || email).charAt(0).toUpperCase()}</span>}
          <div>
            <h2>{name || 'Sem nome'}</h2>
            <p>{email}</p>
            <p className="photo-actions">
              <button type="button" className="link" disabled={sending} onClick={() => picker.current?.click()}>
                {sending ? 'Salvando…' : photo ? 'Trocar foto' : 'Colocar foto'}
              </button>
              {photo && !sending && <button type="button" className="link" onClick={() => void askRemovePhoto()}>Remover</button>}
            </p>
            <input
              ref={picker} type="file" accept="image/*" hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = '' // the same file can be chosen again
                if (file) void changePhoto(() => savePhoto(userId, file), 'Foto salva.')
              }}
            />
          </div>
          <Modal
            title="Alterar nome"
            trigger={name ? 'Alterar nome' : 'Informar nome'}
            className="button secondary"
            done="Nome salvo."
            onSave={async (form) => {
              const { error: failure } = await supabase.auth.updateUser({ data: { name: text(form, 'name') } })
              if (failure) throw new Error(failure.message)
            }}
          >
            <NameField value={name} placeholder="Como quer ser chamado…" />
          </Modal>
        </section>

        <Section Icon={TagBoldDuotoneIcon} tone="cyan" title="Categorias" subtitle={`${data.categories.length} categorias`}>
          <ul className="rows">
            {data.categories.map((category) => {
              const Icon = categoryIcon(category)
              return (
                <li key={category} className="category-row">
                  <span className="cat"><Icon size={20} aria-hidden="true" /></span>
                  <strong>{category}</strong>
                  {lockedCategories.includes(category) ? (
                    <small>padrão</small>
                  ) : (
                    <Menu label={`Mais ações de ${category}`}>
                      <Modal title="Editar categoria" trigger="Editar" className="item" done="Categoria atualizada." onSave={(form) => save(category, text(form, 'name'))}>
                        <NameField value={category} />
                        <p className="hint">Os lançamentos que já usam essa categoria mudam junto.</p>
                      </Modal>
                      <button type="button" className="item" onClick={() => void remove(category)}>Excluir</button>
                    </Menu>
                  )}
                </li>
              )
            })}
          </ul>
          <Modal title="Nova categoria" className="button secondary" done="Categoria criada." onSave={(form) => save(null, text(form, 'name'))}>
            <NameField placeholder="Ex.: presentes…" />
          </Modal>
        </Section>

        <Section Icon={TuningSquare2BoldDuotoneIcon} tone="yellow" title="Preferências" subtitle="Teto do mês">
          <div className="setting">
            <span>Teto do mês<small>{data.budget === undefined ? 'Não informado' : formatCents(data.budget)}</small></span>
            <BudgetForm budget={data.budget} reload={reload} trigger="Alterar" className="link" />
          </div>
        </Section>

        <Section Icon={ShieldKeyholeBoldDuotoneIcon} tone="blue" title="Segurança" subtitle="Senha e aparelhos conectados">
          <div className="setting">
            <span>Senha<small>Sua senha também vale no Stash.</small></span>
            <Modal title="Alterar senha" trigger="Alterar" className="link" submit="Alterar senha" done="Senha alterada." onSave={(form) => changePassword(form, email).finally(() => setAttempt((n) => n + 1))}>
              <label>
                Senha atual
                <input name="current" type="password" required autoComplete="current-password" />
              </label>
              <PasswordField label="Nova senha" choosing />
              <Captcha key={attempt} />
            </Modal>
          </div>
          <div className="setting">
            <span>Todos os aparelhos</span>
            <button type="button" className="link" onClick={() => void leaveAll()}>Sair de todos</button>
          </div>
        </Section>

        <Section Icon={InfoCircleBoldDuotoneIcon} tone="cyan" title={<>Sobre a <Prumo /></>} subtitle="Um ecossistema para o dia a dia.">
          <div className="about">
            <p>Prumo é o que mantém as coisas alinhadas, no lugar certo.</p>
            <p><strong>Wallet:</strong> suas finanças.</p>
            <p><strong>Stash:</strong> sua segunda mente, para guardar o que passa pela cabeça.</p>
            <p>A mesma conta vale nos dois. O Stash mostra dados do Wallet, sem mudar nada neles.</p>
            <StashLink className="link" />
          </div>
        </Section>

        <button type="button" className="button secondary leave" onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Sair</button>
        <Signature />
      </div>
    </>
  )
}
