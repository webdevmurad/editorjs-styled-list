import type { ListData, ListPluginConfig } from '../list-plugin'
import { en } from './language'

const preset = {
    '--styled-list-color-green': '#7c3aed',
    '--styled-list-font-size-big': '24px',
    '--styled-list-line-height': '1.8',
    '--styled-list-indent': '2em',
    '--styled-list-item-gap': '8px',
}

const el = (id: string) => document.getElementById(id)!
const toggle = el('preset') as HTMLInputElement
const toolbar = document.querySelector<HTMLElement>('#workspace .toolbar')!
const tabs = document.querySelectorAll<HTMLButtonElement>('[role=tab]')
const groups = document.querySelectorAll<HTMLButtonElement>('[data-group]')

type Field = 'style' | 'color' | 'size'

function menu<T extends Field>(field: T, defaultKey: `default${Capitalize<T>}`, initial: ListData[T]) {
    const select = el(defaultKey) as HTMLSelectElement
    const buttons = Array.from(toolbar.querySelectorAll<HTMLButtonElement>(`[data-field="${field}"]`))
    const group = buttons[0].parentElement!
    const entries = buttons.map(button => ({ button, value: button.value as ListData[T], enabled: true }))
    let order = [...entries]
    let preferred = initial
    const available = () => order.filter(item => item.enabled)
    const label = (item: typeof entries[number]) => item.button.title

    function update() {
        const choices = available()
        if (!choices.some(item => item.value === preferred)) preferred = choices[0].value
        select.replaceChildren(...choices.map(item => {
            const text = field === 'size' ? label(item).split(' ')[0] : label(item)
            return new Option(text, item.value)
        }))
        select.value = preferred
        for (const item of order) {
            item.button.hidden = !item.enabled
            group.append(item.button)
        }
    }

    function drawOptions(change: (focusRow: number, selector: string) => void) {
        const rows = order.map((item, index) => {
            const row = document.createElement('div')
            const text = document.createElement('label')
            const check = document.createElement('input')
            check.type = 'checkbox'
            check.value = item.value
            check.checked = item.enabled
            check.disabled = item.enabled && available().length === 1
            check.onchange = () => {
                item.enabled = check.checked
                change(index, 'input')
            }
            text.append(check, label(item))
            row.append(text)
            for (const step of [-1, 1]) {
                const target = index + step
                const arrow = document.createElement('button')
                arrow.textContent = step < 0 ? '↑' : '↓'
                const direction = step < 0 ? (en ? 'Move up' : 'Вверх') : (en ? 'Move down' : 'Вниз')
                arrow.title = direction + ' · ' + label(item)
                arrow.setAttribute('aria-label', arrow.title)
                arrow.disabled = !order[target]
                arrow.onclick = () => {
                    order.splice(index, 1)
                    order.splice(target, 0, item)
                    change(target, step < 0 ? 'button:first-of-type:enabled' : 'button:last-of-type:enabled')
                }
                row.append(arrow)
            }
            return row
        })
        el('options').replaceChildren(...rows)
    }

    return {
        field, select, update, drawOptions,
        setDefault() { preferred = select.value as ListData[T] },
        reset() {
            order = [...entries]
            for (const item of order) item.enabled = true
            preferred = initial
        },
        showFor(current?: ListData) {
            const choices = available()
            group.hidden = choices.length === 1 && (!current || choices[0].value === current[field])
        },
        config() {
            const choices = available()
            const original = choices.length === entries.length && choices.every((item, i) => item === entries[i])
            const fallback = original ? initial : choices[0].value
            return {
                ...(preferred === fallback ? {} : { [defaultKey]: preferred }),
                ...(original ? {} : { [field + 's']: choices.map(item => item.value) }),
            }
        },
    }
}

const menus = [
    menu('style', 'defaultStyle', 'unordered'),
    menu('color', 'defaultColor', 'black'),
    menu('size', 'defaultSize', 'default'),
]
let active = menus[0]

export function listConfig(): ListPluginConfig {
    return Object.assign({}, ...menus.map(menu => menu.config()))
}

export function showToolbar(current?: ListData) {
    for (const menu of menus) menu.showFor(current)
    toolbar.hidden = !toolbar.querySelector('[role=group]:not([hidden])')
    el('fixed').hidden = !toolbar.hidden
}

function showPreset() {
    const workspace = el('workspace')
    for (const [key, value] of Object.entries(preset)) {
        if (toggle.checked) workspace.style.setProperty(key, value)
        else workspace.style.removeProperty(key)
    }
    el('css-example').hidden = !toggle.checked
}

function showSnippet() {
    const lines = ['list: {', '  class: ListPlugin,', '  inlineToolbar: true,']
    const config = Object.entries(listConfig())
    if (config.length) {
        lines.push('  config: {')
        for (const [key, value] of config) {
            const literal = Array.isArray(value) ? `['${value.join("', '")}']` : `'${value}'`
            lines.push(`    ${key}: ${literal},`)
        }
        lines.push('  },')
    }
    lines.push('},')
    el('config-code').textContent = lines.join('\n')
}

function setTab(tab: HTMLButtonElement) {
    for (const button of tabs) {
        const selected = button === tab
        button.setAttribute('aria-selected', String(selected))
        button.tabIndex = selected ? 0 : -1
        el(button.getAttribute('aria-controls')!).hidden = !selected
    }
    el('copy').hidden = tab !== tabs[0]
    el('reset-settings').hidden = tab === tabs[0]
}

export function setupSettings(apply: () => void) {
    function draw() {
        for (const menu of menus) menu.update()
        for (const button of groups) button.setAttribute('aria-pressed', String(button.dataset.group === active.field))
        active.drawOptions(change)
        showSnippet()
    }
    function change(focusRow?: number, selector = 'input') {
        draw()
        if (focusRow !== undefined) {
            const row = el('options').children[focusRow]
            const target = row.querySelector<HTMLElement>(selector) ?? row.querySelector('button:enabled')
            if (target instanceof HTMLElement) target.focus({ preventScroll: true })
        }
        apply()
    }
    for (const menu of menus) {
        menu.select.onchange = () => {
            menu.setDefault()
            change()
        }
    }
    for (const button of groups) {
        button.onclick = () => {
            active = menus.find(menu => menu.field === button.dataset.group)!
            draw()
        }
    }
    for (const tab of tabs) {
        tab.onclick = () => setTab(tab)
        tab.onkeydown = event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            const next = tab === tabs[0] ? tabs[1] : tabs[0]
            setTab(next)
            next.focus()
        }
    }
    el('css-code').textContent = ['#editor {', ...Object.entries(preset).map(([key, value]) => `  ${key}: ${value};`), '}'].join('\n')
    toggle.onchange = showPreset
    el('reset-settings').onclick = () => {
        for (const menu of menus) menu.reset()
        toggle.checked = false
        showPreset()
        change()
    }
    draw()
    return draw
}
