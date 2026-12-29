import '@fontsource-variable/inter'
import './style.css'
import EditorJS, { type OutputData } from '@editorjs/editorjs'
import { IconListBulleted, IconListNumbered } from '@codexteam/icons'
import { ListPlugin } from '../list-plugin'
import { sample } from './sample'
import { en, localize } from './language'

localize()
const el = (selector: string) => document.querySelector<HTMLElement>(selector)!
const holder = el('#editor')
const controls = document.querySelectorAll<HTMLButtonElement>('[data-field]')
const dialog = document.querySelector('dialog')!
let activeId = sample.blocks[0].id!
let data: OutputData = { blocks: [] }
let wholeDocument = false
let revision = 0

export const editor = new EditorJS({
    holder, minHeight: 34,
    data: structuredClone(sample),
    tools: { list: { class: ListPlugin, inlineToolbar: true } },
    placeholder: en ? 'Start typing…' : 'Начните писать…',
    i18n: en ? undefined : { messages: {
        ui: {
            toolbar: { toolbox: { Add: 'Добавить' } },
            blockTunes: { toggler: { 'Click to tune': 'Настройки блока', 'or drag to move': 'или перетащите блок' } },
            popover: { Filter: 'Поиск', 'Nothing found': 'Ничего не найдено' },
        },
        toolNames: { 'Styled List': 'Список', Text: 'Текст', Bold: 'Жирный', Italic: 'Курсив', Link: 'Ссылка' },
        blockTunes: {
            delete: { Delete: 'Удалить', 'Click to delete': 'Подтвердите удаление' },
            moveUp: { 'Move up': 'Вверх' }, moveDown: { 'Move down': 'Вниз' },
        },
    } },
    onChange: sync,
})

// Keep user text out of HTML while styling JSON keys and strings.
function renderJSON(value: unknown) {
    const code = el('code')
    const json = JSON.stringify(value, null, 2)
    if (json === code.textContent) return
    const fragment = document.createDocumentFragment()
    let last = 0
    for (const token of json.matchAll(/"(?:[^"\\]|\\.)*"/g)) {
        const start = token.index
        fragment.append(json.slice(last, start))
        last = start + token[0].length
        const part = document.createElement('span')
        part.className = json[last] === ':' ? 'key' : 'value'
        part.textContent = token[0]
        fragment.append(part)
    }
    fragment.append(json.slice(last))
    code.replaceChildren(fragment)
}

function display() {
    const blocks = editor.blocks
    const focused = blocks.getById(activeId) ?? blocks.getBlockByIndex(0)
    if (focused) activeId = focused.id
    holder.querySelectorAll('.current').forEach(node => node.classList.remove('current'))
    focused?.holder.classList.add('current')
    const current = data.blocks.find(item => item.id === activeId)
    const valid = current?.type === 'list'
    for (const button of controls) {
        button.disabled = !valid || editor.readOnly.isEnabled
        button.setAttribute('aria-pressed', String(valid && current.data[button.dataset.field!] === button.value))
    }
    const lists = data.blocks.filter(block => block.type === 'list')
    const count = lists.reduce((sum, item) => sum + item.data.items.length, 0)
    el('#counts').textContent = en ? `Lists: ${lists.length}  ·  Items: ${count}` : `Списков: ${lists.length}  ·  Пунктов: ${count}`
    el('#active').textContent = focused
        ? `${en ? 'Block' : 'Блок'} ${blocks.getBlockIndex(activeId) + 1} ${en ? 'of' : 'из'} ${blocks.getBlocksCount()}` : ''
    renderJSON(wholeDocument ? data : current ?? {})
}

async function sync() {
    const request = ++revision
    // Editor.js disables save() in preview mode. Reuse the snapshot taken on entry.
    if (!editor.readOnly.isEnabled) {
        const snapshot = await editor.save()
        if (request !== revision) return
        data = snapshot
    }
    display()
    el('#status').textContent = editor.readOnly.isEnabled
        ? (en ? 'Read only' : 'Только чтение') : (en ? 'Live updates' : 'Обновляется автоматически')
}

function selectBlock(event: Event) {
    if (!(event.target instanceof HTMLElement)) return
    const block = editor.blocks.getBlockByElement(event.target)
    if (!block || block.id === activeId) return
    activeId = block.id
    display()
}

function setup() {
    holder.addEventListener('focusin', selectBlock)
    holder.addEventListener('pointerdown', selectBlock)
    el('[value=ordered]').innerHTML = IconListNumbered
    el('[value=unordered]').innerHTML = IconListBulleted
    for (const button of controls) {
        button.onclick = async () => {
            if (button.getAttribute('aria-pressed') === 'true') return
            await editor.blocks.update(activeId, { [button.dataset.field!]: button.value })
            await sync()
        }
    }

    el('#add').onclick = async () => {
        const block = editor.blocks.insert('list', {}, {}, editor.blocks.getBlocksCount(), true)
        activeId = block.id
        block.holder.querySelector('li')?.focus()
        block.holder.scrollIntoView({ block: 'nearest' })
        await sync()
    }

    el('#preview').onclick = async () => {
        await sync()
        const preview = await editor.readOnly.toggle()
        el('#preview').setAttribute('aria-pressed', String(preview))
        el('#preview span').textContent = preview ? (en ? 'Edit' : 'Редактировать') : (en ? 'Preview' : 'Просмотр')
        for (const selector of ['#add', '#reset']) el(selector).toggleAttribute('disabled', preview)
        await sync()
    }

    for (const id of ['single', 'all']) {
        el('#' + id).onclick = () => {
            wholeDocument = id === 'all'
            el('#single').setAttribute('aria-pressed', String(!wholeDocument))
            el('#all').setAttribute('aria-pressed', String(wholeDocument))
            display()
            el('pre').scrollTop = 0
        }
    }
    el('#copy').onclick = async () => {
        await sync()
        try {
            await navigator.clipboard.writeText(el('code').textContent || '')
            el('#copy span').textContent = en ? 'Copied' : 'Скопировано'
        } catch {
            window.getSelection()?.selectAllChildren(el('code'))
            el('#copy span').textContent = en ? 'Press Ctrl+C' : 'Нажмите Ctrl+C'
        }
        setTimeout(() => el('#copy span').textContent = en ? 'Copy' : 'Копировать', 2200)
    }
    el('#reset').onclick = () => {
        dialog.returnValue = ''
        dialog.showModal()
    }
    dialog.onclose = async () => {
        if (dialog.returnValue !== 'reset') return
        await editor.render(structuredClone(sample))
        activeId = sample.blocks[0].id!
        await sync()
    }
    return sync()
}

editor.isReady.then(setup).catch(error => {
    el('#status').textContent = en ? 'Could not load the editor' : 'Ошибка инициализации редактора'
    console.error(error)
})
