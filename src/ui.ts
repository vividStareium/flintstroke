import { StorageError } from './i18n/errors'
import { tr } from './i18n'
import { html } from './format'
import { wordmark } from './brand'
import { defaults, type Options, type Task } from './templates'
import type { AppState } from './records'

export const root = document.getElementById('root')!
export const el = (id: string) => document.getElementById(id)!
export const field = (id: string) => el(id) as HTMLInputElement
export const btn = (name: string, label: string, kind = '', attrs = '') =>
  `<button type="button" class="${kind}" data-do="${html(name)}" ${attrs}>${label}</button>`
export const header = (
  left: string,
  right: string,
) => `<header>${wordmark()}<i></i><div id="left">${left}</div><div id="actions">${right}</div>
  <nav><button aria-label="${tr('common.minimize')}" data-do="min">─</button><button aria-label="${tr('common.maximize')}" data-do="max">□</button><button aria-label="${tr('common.close')}" data-do="close">×</button></nav></header>`
export const frame = (left: string, body: string, right = '', status = '') => {
  el('notice')?.remove()
  root.innerHTML = `${header(left, right)}<main>${body}</main>
  <footer>${
    status ||
    `<div id="bar"></div><div class="mode"><span>⌨　<span id="codeStatus"></span></span><i></i><span id="strict">${tr('common.strict')}</span><span id="status"></span></div>
  <section><b id="cpm">—</b> CPM <b id="kps">—</b> KPS <b id="acc">—</b><span id="acc-label"> ${tr('common.accuracy')}</span></section>
  <div class="clock"><span id="progress"></span> ◷ <b id="time">00:00.0</b></div>`
  }</footer>`
}
export type ViewName = 'library' | 'auto' | 'stats' | 'history' | 'data'
export type PageCtrl = {
  localize?: () => void
  discard?: () => Promise<boolean>
  act?: (name: string, button: HTMLButtonElement) => unknown
  key?: (e: KeyboardEvent) => void
  dispose?: () => void
}
export type Context = {
  series: (group: import('./schedule').Group) => void
  data: AppState
  launch: (task: Task) => void
  go: (name: ViewName, arg?: string) => Promise<void>
}
export async function storage(key: string, ...args: unknown[]) {
  const value = await window.desktop.store(key, ...args)
  if (value?.storeError) throw new StorageError(value.storeError)
  return value
}
export async function getData(): Promise<AppState> {
  const data = await storage('state')
  return { ...data, options: { ...defaults, ...data.options } }
}
export function notice(msg: string) {
  el('notice')?.remove()
  const div = document.createElement('div')
  div.id = 'notice'
  div.setAttribute('role', 'status')
  div.textContent = msg
  document.body.append(div)
  setTimeout(() => div.remove(), 3600)
}
export function modal(
  title: string,
  body: string,
  ok = tr('common.confirm'),
  danger = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog')
    d.innerHTML = `<form method="dialog"><h2>${html(title)}</h2>${body}<div class="row"><button value="cancel" autofocus>${tr('common.cancel')}</button><button value="ok" class="${danger ? 'danger' : 'primary'}">${html(ok)}</button></div></form>`
    d.addEventListener(
      'close',
      () => {
        resolve(d.returnValue === 'ok')
        queueMicrotask(() => d.remove())
      },
      { once: true },
    )
    document.body.append(d)
    d.showModal()
  })
}
export function segments<T extends string>(key: string, labels: Record<T, string>, active: string) {
  return `<div class="segments">${Object.entries(labels)
    .map(([v, label]) =>
      btn(
        key + ':' + v,
        String(label),
        v === active ? 'active' : '',
        'aria-pressed="' + (v === active) + '"',
      ),
    )
    .join('')}</div>`
}
export function setOption(options: Options, attr: string, v: string) {
  if (attr === 'mode' || attr === 'layout' || attr === 'feedback') Object.assign(options, { [attr]: v })
}
export function readable(n: number) {
  return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MiB' : n > 0 ? Math.ceil(n / 1024) + ' KiB' : '0 KiB'
}
