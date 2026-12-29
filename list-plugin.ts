import type { BlockToolConstructorOptions, PopoverItemType, SanitizerConfig } from '@editorjs/editorjs'
import { IconListBulleted, IconListNumbered, IconText } from '@codexteam/icons'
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
    br: {}, b: {}, strong: {}, i: {}, em: {},
    u: { class: true }, span: { class: true },
    a: element => /^(https?:|mailto:|tel:|\/|#)/i.test(element.getAttribute('href') || '')
        ? { href: true } : false,
}

function dot(fill: string) {
    return `<svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="${fill}"/></svg>`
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

    constructor(private options: Options) {
        const { data, api, readOnly } = options
        this.style = data.style === 'ordered' ? 'ordered' : 'unordered'
        this.color = data.color && Object.hasOwn(colors, data.color) ? data.color
            : data.classColor === colors.orange ? 'orange' : data.classColor === colors.green ? 'green' : 'black'
        this.size = data.size === 'big' || (!data.size && data.classSize === sizes.big) ? 'big' : 'default'
        this.root.className = 'cdx-styled-list'
        this.list = document.createElement(this.style === 'ordered' ? 'ol' : 'ul')
        this.root.append(this.list)
        this.refresh()
        for (const html of readListItems(data)) {
            const item = this.createItem()
            item.innerHTML = api.sanitizer.clean(html, inline)
            this.list.append(item)
        }
        if (!readOnly) this.root.addEventListener('keydown', event => this.handleKey(event))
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
        const option = (title: keyof typeof translations, icon: string, isActive: boolean, apply: () => void) => ({
            title: this.label(title), icon, isActive, closeOnActivate: true,
            onActivate: () => {
                apply()
                this.refresh()
                this.options.block.dispatchChange()
            },
        })
        return [
            option('Numbered', IconListNumbered, this.style === 'ordered', () => this.style = 'ordered'),
            option('Bulleted', IconListBulleted, this.style === 'unordered', () => this.style = 'unordered'),
            { type: 'separator' as PopoverItemType.Separator },
            option('Black', dot('#191919'), this.color === 'black', () => this.color = 'black'),
            option('Orange', dot('#bf5000'), this.color === 'orange', () => this.color = 'orange'),
            option('Green', dot('#087c54'), this.color === 'green', () => this.color = 'green'),
            { type: 'separator' as PopoverItemType.Separator },
            option('Regular size', IconText, this.size === 'default', () => this.size = 'default'),
            option('Large size', IconText, this.size === 'big', () => this.size = 'big'),
        ]
    }

    private focus(item: HTMLElement, offset = 0) {
        item.focus()
        window.getSelection()?.collapse(item, offset)
    }

    private exitList(item: HTMLElement) {
        const { api, block } = this.options
        const index = api.blocks.getBlockIndex(block.id)
        const replace = this.list.children.length === 1
        if (!replace) item.remove()
        const paragraph = api.blocks.insert('paragraph', {}, {}, replace ? index : index + 1, true, replace)
        api.caret.setToBlock(paragraph, 'start')
    }

    private handleKey(event: KeyboardEvent) {
        const item = event.target
        if (!(item instanceof HTMLLIElement) || event.isComposing || event.shiftKey) return
        const selection = window.getSelection()
        if (!selection?.rangeCount) return
        const range = selection.getRangeAt(0)
        if (!item.contains(range.commonAncestorContainer)) return
        const prev = item.previousElementSibling as HTMLLIElement | null
        const next = item.nextElementSibling as HTMLLIElement | null

        if (event.key === 'Enter') {
            event.preventDefault()
            event.stopPropagation()
            if (!next && !item.textContent?.trim()) return this.exitList(item)
            range.deleteContents()
            range.setEnd(item, item.childNodes.length)
            const after = this.createItem()
            after.append(range.extractContents())
            item.after(after)
            this.focus(after)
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
            if (!left.textContent) left.replaceChildren()
            const offset = left.childNodes.length
            if (right.textContent) left.append(...right.childNodes)
            right.remove()
            this.focus(left, offset)
        } else if (backwards && !next && !item.textContent) {
            event.preventDefault()
            event.stopPropagation()
            this.exitList(item)
        }
    }

    save(): ListData {
        return {
            classColor: colors[this.color], classSize: sizes[this.size],
            color: this.color, size: this.size, style: this.style,
            items: Array.from(this.list.children, item =>
                item.innerHTML === '<br>' ? '' : this.options.api.sanitizer.clean(item.innerHTML, inline)),
        }
    }
}
