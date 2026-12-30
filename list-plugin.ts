import type { BlockToolConstructorOptions, PopoverItemParams, PopoverItemType, SanitizerConfig } from '@editorjs/editorjs'
import { IconListBulleted, IconListNumbered, IconText } from '@codexteam/icons'
import { ListHistory } from './history'
import './list-plugin.css'

const colors = { black: 'cdxColorBlack', orange: 'cdxColorOrange', green: 'cdxColorGreen' } as const
const sizes = { default: 'cdxFontSizeDefault', big: 'cdxFontSizeBig' } as const

export interface ListData {
    style: 'ordered' | 'unordered'
    color: keyof typeof colors
    size: keyof typeof sizes
    classColor: typeof colors[keyof typeof colors]
    classSize: typeof sizes[keyof typeof sizes]
    items: string[]
}

export interface ListPluginConfig {
    language?: 'en' | 'ru'
    placeholder?: string
    defaultStyle?: ListData['style']
    defaultColor?: ListData['color']
    defaultSize?: ListData['size']
    styles?: readonly ListData['style'][]
    colors?: readonly ListData['color'][]
    sizes?: readonly ListData['size'][]
}

export type ListInput = Partial<Omit<ListData, 'items'>> & {
    items?: Array<string | { content: string, items?: never[], meta?: object }>
}

const translations = {
    'List item': 'Пункт списка', 'Numbered': 'Нумерованный', 'Bulleted': 'Маркированный',
    'Black': 'Чёрный', 'Orange': 'Оранжевый', 'Green': 'Зелёный',
    'Regular size': 'Обычный размер', 'Large size': 'Крупный размер',
}

// Reject unsupported structure before the editor can replace objects with strings.
export function readListItems(data: ListInput): string[] {
    if (data.style !== undefined && data.style !== 'ordered' && data.style !== 'unordered') {
        throw new TypeError('Styled List supports only ordered and unordered lists')
    }
    if (data.items === undefined) return ['']
    if (!Array.isArray(data.items)) throw new TypeError('Expected an array of list items')
    if (!data.items.length) return ['']
    return data.items.map(item => {
        if (typeof item === 'string') return item
        if (item && typeof item.content === 'string' &&
            (item.items === undefined || (Array.isArray(item.items) && !item.items.length))) {
            return item.content
        }
        throw new TypeError('Styled List requires flat items. Convert nested lists before loading.')
    })
}

const inline: SanitizerConfig = {
    br: {}, b: {}, strong: {}, i: {}, em: {}, mark: {},
    u: { class: true }, span: { class: true },
    a: element => {
        const href = element.getAttribute('href')?.trim()
        if (!href) return false
        try {
            const url = new URL(href, 'https://editor.invalid/')
            return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) ? { href: true } : false
        } catch { return false }
    },
}

function dot(color: ListData['color'], fallback: string) {
    const fill = `var(--styled-list-color-${color}, ${fallback})`
    return `<svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="${fill}"/></svg>`
}

type Choice<T> = readonly [value: T, title: keyof typeof translations, icon: string]

const styleMenu = [
    ['ordered', 'Numbered', IconListNumbered],
    ['unordered', 'Bulleted', IconListBulleted],
] as const
const colorMenu = [
    ['black', 'Black', dot('black', '#191919')],
    ['orange', 'Orange', dot('orange', '#bf5000')],
    ['green', 'Green', dot('green', '#087c54')],
] as const
const sizeMenu = [
    ['default', 'Regular size', IconText],
    ['big', 'Large size', IconText],
] as const

function menuGroup<T extends string>(
    builtIn: readonly Choice<T>[], requested: readonly T[] | undefined, preferred: T | undefined, fallback: T,
) {
    const selected = Array.isArray(requested)
        ? [...new Set(requested)]
            .map(value => builtIn.find(([code]) => code === value))
            .filter(item => item !== undefined)
        : []
    const choices = selected.length ? selected : builtIn
    // The built-in menu lists Numbered first, but the original default is Bulleted.
    const initial = choices.find(([code]) => code === preferred)?.[0] ?? selected[0]?.[0] ?? fallback
    return { choices, initial }
}

// Read block boundaries in the inert template before stripping block tags.
// Collect child lists separately so a parent's HTML never repeats its descendants.
function pastedRows(html: string): string[] {
    const template = document.createElement('template')
    template.innerHTML = html
    const rows: string[] = []
    const line = template.content.ownerDocument.createElement('div')
    const blocks = 'li,ul,ol,p,div'
    function flush() {
        if (line.textContent?.trim() || line.querySelector('br')) rows.push(line.innerHTML)
        line.replaceChildren()
    }
    function visit(parent: ParentNode) {
        for (const child of Array.from(parent.childNodes)) {
            if (child instanceof Element && (child.matches(blocks) || child.querySelector(blocks))) {
                flush()
                visit(child)
                flush()
            } else {
                line.append(child)
            }
        }
    }
    if (template.content.querySelector(blocks)) visit(template.content)
    flush()
    return rows
}

type Options = BlockToolConstructorOptions<ListInput, ListPluginConfig>

export class ListPlugin {
    static get toolbox() { return { title: 'Styled List', icon: IconListBulleted } }
    static get isReadOnlySupported() { return true }
    static get enableLineBreaks() { return true }
    static get sanitize() { return { items: inline } }

    private root = document.createElement('div')
    private list: HTMLOListElement | HTMLUListElement
    private style: ListData['style']
    private color: ListData['color']
    private size: ListData['size']
    private readonly styles
    private readonly colors
    private readonly sizes
    private history = new ListHistory()

    constructor(private options: Options) {
        const { data, api, readOnly, config } = options
        this.styles = menuGroup(styleMenu, config?.styles, config?.defaultStyle, 'unordered')
        this.colors = menuGroup(colorMenu, config?.colors, config?.defaultColor, 'black')
        this.sizes = menuGroup(sizeMenu, config?.sizes, config?.defaultSize, 'default')

        // Only empty block data uses the configured choices. Preserve even hidden saved values.
        if (Object.keys(data).length === 0) {
            this.style = this.styles.initial
            this.color = this.colors.initial
            this.size = this.sizes.initial
        } else {
            this.style = data.style === 'ordered' ? 'ordered' : 'unordered'
            this.color = typeof data.color === 'string' && Object.hasOwn(colors, data.color) ? data.color
                : data.classColor === colors.orange ? 'orange' : data.classColor === colors.green ? 'green' : 'black'
            this.size = data.size === 'big' || (!data.size && data.classSize === sizes.big) ? 'big' : 'default'
        }
        this.root.className = 'cdx-styled-list'
        this.list = document.createElement(this.style === 'ordered' ? 'ol' : 'ul')
        this.root.append(this.list)
        this.refresh()
        for (const html of readListItems(data)) {
            const item = this.createItem()
            item.innerHTML = api.sanitizer.clean(html, inline)
            if (!readOnly && item.lastChild?.nodeName === 'BR') this.addCaretSpace(item.lastChild)
            this.list.append(item)
        }
        if (!readOnly) {
            this.root.addEventListener('keydown', event => this.handleKey(event))
            this.root.addEventListener('paste', event => this.paste(event))
            this.root.addEventListener('beforeinput', event => {
                const item = event.target
                if (!(item instanceof HTMLLIElement) || event.defaultPrevented) return
                const type = event.inputType
                if (type === 'historyUndo' || type === 'historyRedo') {
                    this.history.restore(this.list, type === 'historyRedo', event)
                } else if (type === 'insertLineBreak') {
                    const selection = window.getSelection()
                    if (!selection?.rangeCount) return
                    const range = selection.getRangeAt(0)
                    if (item.contains(range.commonAncestorContainer)) this.lineBreak(event, item, range)
                } else {
                    this.history.record(item, 1, 1, type === 'insertText' || event.isComposing)
                }
            })
        }
    }

    render() { return this.root }

    private label(key: keyof typeof translations) {
        const language = this.options.config?.language ?? document.documentElement.lang.split('-')[0]
        return language === 'ru' ? translations[key] : this.options.api.i18n.t(key)
    }

    private createItem() {
        const item = document.createElement('li')
        if (!this.options.readOnly) {
            item.contentEditable = 'true'
            item.dataset.placeholder = this.options.config?.placeholder ?? this.label('List item')
        }
        return item
    }

    private refresh() {
        const tag = this.style === 'ordered' ? 'ol' : 'ul'
        if (this.list.localName !== tag) {
            const next = document.createElement(tag)
            next.append(...this.list.children)
            this.list.replaceWith(next)
            this.list = next
        }
        this.list.className = `${colors[this.color]} ${sizes[this.size]}`
    }

    renderSettings() {
        const items: PopoverItemParams[] = []
        if (this.options.readOnly) return items

        const addGroup = <T extends string>(choices: readonly Choice<T>[], current: T, select: (value: T) => void) => {
            // Keep a single replacement visible until the user applies it to an older list.
            if (choices.length === 1 && choices[0][0] === current) return
            if (items.length) items.push({ type: 'separator' as PopoverItemType.Separator })
            for (const [value, title, icon] of choices) {
                items.push({
                    title: this.label(title), icon, isActive: value === current, closeOnActivate: true,
                    onActivate: () => {
                        select(value)
                        this.refresh()
                        this.options.block.dispatchChange()
                    },
                })
            }
        }
        addGroup(this.styles.choices, this.style, value => this.style = value)
        addGroup(this.colors.choices, this.color, value => this.color = value)
        addGroup(this.sizes.choices, this.size, value => this.size = value)
        return items
    }

    private focus(item: HTMLElement, offset = 0) {
        item.focus()
        window.getSelection()?.collapse(item, offset)
    }

    // Keep an empty final line editable. Only the real break belongs in saved HTML.
    private addCaretSpace(br: ChildNode) {
        const filler = document.createElement('br')
        filler.dataset.filler = ''
        br.after(filler)
    }

    private lineBreak(event: Event, item: HTMLLIElement, range: Range) {
        event.preventDefault()
        event.stopPropagation()
        this.history.record(item)
        range.deleteContents()
        const br = document.createElement('br')
        range.insertNode(br)
        if (!br.nextSibling?.textContent && !br.nextElementSibling) this.addCaretSpace(br)
        range.setStartAfter(br)
        range.collapse(true)
        window.getSelection()?.collapse(range.startContainer, range.startOffset)
    }

    private paste(event: ClipboardEvent) {
        const item = event.target
        const data = event.clipboardData
        const selection = window.getSelection()
        if (!(item instanceof HTMLLIElement) || !data || !selection?.rangeCount || data.files.length) return
        const range = selection.getRangeAt(0)
        if (!item.contains(range.commonAncestorContainer)) return

        const entries = pastedRows(data.getData('text/html'))
        const lines = data.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')
        if (entries.length < 2 && lines.length < 2) return

        event.preventDefault()
        event.stopPropagation()
        const formatted = entries.length > 1
        const rows = (formatted ? entries : lines).map(line => {
            const row = this.createItem()
            if (formatted) row.innerHTML = this.options.api.sanitizer.clean(line, inline)
            else row.textContent = line
            return row
        })
        this.history.record(item, 1, rows.length)
        range.deleteContents()
        range.setEnd(item, item.childNodes.length)
        const tail = range.extractContents()
        if (!item.textContent && item.innerHTML === '<br>') item.replaceChildren()
        item.append(...rows.shift()!.childNodes)
        item.after(...rows)
        const last = rows.at(-1) ?? item
        const offset = last.childNodes.length
        if (tail.textContent || !tail.querySelector('br:only-child')) last.append(tail)
        this.focus(last, offset)
    }

    private exitList(item: HTMLElement) {
        const { api, block } = this.options
        const index = api.blocks.getBlockIndex(block.id)
        const replace = this.list.children.length === 1
        if (!replace) {
            this.history.record(item.previousElementSibling as HTMLLIElement, 2, 1)
            item.remove()
        }
        const paragraph = api.blocks.insert('paragraph', {}, {}, replace ? index : index + 1, true, replace)
        api.caret.setToBlock(paragraph, 'start')
    }

    private handleKey(event: KeyboardEvent) {
        const item = event.target
        if (!(item instanceof HTMLLIElement) || event.isComposing || event.defaultPrevented) return
        if ((event.ctrlKey || event.metaKey) && !event.altKey) {
            const key = event.key.toLowerCase()
            const redo = key === 'y' || (key !== 'z' && event.code === 'KeyY')
            if (redo || key === 'z' || event.code === 'KeyZ') {
                return this.history.restore(this.list, redo || event.shiftKey, event)
            }
        }
        const selection = window.getSelection()
        if (!selection?.rangeCount) return
        const range = selection.getRangeAt(0)
        if (!item.contains(range.commonAncestorContainer)) return
        const prev = item.previousElementSibling as HTMLLIElement | null
        const next = item.nextElementSibling as HTMLLIElement | null

        if (event.key === 'Enter') {
            if (event.shiftKey) return this.lineBreak(event, item, range)
            event.preventDefault()
            event.stopPropagation()
            if (!next && !item.textContent?.trim()) return this.exitList(item)
            this.history.record(item, 1, 2)
            range.deleteContents()
            range.setEnd(item, item.childNodes.length)
            const after = this.createItem()
            after.append(range.extractContents())
            item.after(after)
            this.focus(after)
            // Start inside the continued formatting run, even in Firefox.
            let first: Node = after
            while (first.firstChild) first = first.firstChild
            if (first.nodeType === Node.TEXT_NODE) selection.collapse(first, 0)
            return
        }

        if (!range.collapsed || (event.key !== 'Backspace' && event.key !== 'Delete')) return
        const backwards = event.key === 'Backspace'
        const edge = range.cloneRange()
        if (backwards) edge.setStart(item, 0)
        else edge.setEnd(item, item.childNodes.length)
        if (edge.toString().length || (edge.cloneContents().querySelector('br') && item.textContent)) return

        const left = backwards ? prev : item
        const right = backwards ? item : next
        if (left && right) {
            event.preventDefault()
            event.stopPropagation()
            this.history.record(left, 2, 1)
            if (!left.textContent) left.replaceChildren()
            const offset = left.childNodes.length
            if (right.textContent) left.append(...right.childNodes)
            right.remove()
            this.focus(left, offset)
        } else if (backwards && !prev && !next && !item.textContent) {
            event.preventDefault()
            event.stopPropagation()
            this.exitList(item)
        }
    }

    save(): ListData {
        return {
            classColor: colors[this.color], classSize: sizes[this.size],
            color: this.color, size: this.size, style: this.style,
            items: Array.from(this.list.children, item => {
                if (!this.options.readOnly && item.innerHTML === '<br>') return ''
                const html = item.innerHTML.replace(/<br data-filler="">/g, '')
                return this.options.api.sanitizer.clean(html, inline)
            }),
        }
    }
}
