import assert from 'node:assert/strict'
import { after, afterEach, before, beforeEach, test } from 'node:test'
import { chromium, firefox, webkit } from 'playwright-core'
import { createServer } from 'vite'

let server, browser, page
const errors = []

before(async () => {
    server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
    await server.listen()
    const engine = process.env.BROWSER
    if (engine && ['chromium', 'firefox', 'webkit'].includes(engine)) {
        browser = await ({ chromium, firefox, webkit })[engine].launch()
    } else {
        browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
    }
})

after(async () => {
    await browser?.close()
    await server?.close()
})

beforeEach(async () => {
    errors.length = 0
    page = await browser.newPage()
    page.setDefaultTimeout(5000)
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForSelector('.current li')
})
afterEach(async () => {
    await page?.close()
    assert.deepEqual(errors, [])
})

const save = () => page.evaluate(async () => {
    const { editor } = await import('/demo/main.ts')
    return (await editor.save()).blocks
})
const render = blocks => page.evaluate(async blocks => {
    const { editor } = await import('/demo/main.ts')
    await editor.render({ blocks })
}, blocks)
const json = async () => JSON.parse(await page.locator('code').textContent())

const configured = { defaultStyle: 'ordered', defaultColor: 'green', defaultSize: 'big' }
const listData = (items, style = 'unordered', color = 'black', size = 'default') => ({
    style, color, size, items,
    classColor: { black: 'cdxColorBlack', orange: 'cdxColorOrange', green: 'cdxColorGreen' }[color],
    classSize: size === 'big' ? 'cdxFontSizeBig' : 'cdxFontSizeDefault',
})

async function openDefaults() {
    await page.goto(new URL('/tests/defaults.html', server.resolvedUrls.local[0]).href)
}

test('Toolbox applies list defaults, then saves user overrides across reload and read-only mode', async () => {
    await openDefaults()
    await page.evaluate(async config => {
        window.editor = await createEditor(config, { blocks: [
            { type: 'list', data: { items: ['Saved'], color: 'black', style: 'unordered', size: 'default' } },
            { type: 'paragraph', data: { text: '' } },
        ] })
    }, configured)
    await page.locator('.ce-paragraph').click()
    await page.locator('.ce-toolbar__plus').click()
    await page.getByText('Styled List', { exact: true }).first().click()
    const item = page.locator('.cdx-styled-list ol.cdxColorGreen.cdxFontSizeBig li')
    await item.fill('New')
    const data = () => page.evaluate(async () => (await editor.save()).blocks.map(block => block.data))
    assert.deepEqual(await data(), [listData(['Saved']), listData(['New'], 'ordered', 'green', 'big')])

    await item.click()
    await page.locator('.ce-toolbar__settings-btn').click()
    await page.locator('.ce-settings').getByText('Orange', { exact: true }).first().click()
    const expected = [listData(['Saved']), listData(['New'], 'ordered', 'orange', 'big')]
    assert.deepEqual(await data(), expected)
    await page.evaluate(async () => {
        const saved = await editor.save()
        editor.destroy()
        window.editor = await createEditor({ defaultColor: 'green' }, saved, true)
    })
    assert.equal(await page.locator('.cdx-styled-list ul.cdxColorBlack.cdxFontSizeDefault li').innerText(), 'Saved')
    assert.equal(await page.locator('.cdx-styled-list ol.cdxColorOrange.cdxFontSizeBig li').innerText(), 'New')
    assert.equal(await page.locator('li[contenteditable=true]').count(), 0)
    await page.evaluate(() => editor.readOnly.toggle(false))
    assert.deepEqual(await data(), expected)
})

test('All 12 default combinations and independent options use the six-field output', async () => {
    await openDefaults()
    const cases = [
        [undefined, listData([''])],
        [{ defaultStyle: 'ordered' }, listData([''], 'ordered')],
        [{ defaultColor: 'orange' }, listData([''], 'unordered', 'orange')],
        [{ defaultSize: 'big' }, listData([''], 'unordered', 'black', 'big')],
        [{ defaultStyle: 'numbered', defaultColor: 'red', defaultSize: 'large' }, listData([''])],
        [{ defaultStyle: null, defaultColor: ['green'], defaultSize: 'big' }, listData([''], 'unordered', 'black', 'big')],
        [{ defaultStyle: 'ordered', defaultColor: 'constructor', defaultSize: 4 }, listData([''], 'ordered')],
    ]
    for (const style of ['ordered', 'unordered']) {
        for (const color of ['black', 'orange', 'green']) {
            for (const size of ['default', 'big']) {
                cases.push([{ defaultStyle: style, defaultColor: color, defaultSize: size }, listData([''], style, color, size)])
            }
        }
    }
    const actual = await page.evaluate(async configs => {
        const results = []
        for (const config of configs) {
            const editor = await createEditor(config)
            const block = editor.blocks.insert('list', {})
            results.push((await block.save()).data)
            editor.destroy()
        }
        return results
    }, cases.map(([config]) => config))
    assert.deepEqual(actual, cases.map(([, expected]) => expected))
})

test('Supplying items or partial data keeps v1.0.1 formatting, including legacy class names', async () => {
    await openDefaults()
    const inputs = [
        { items: [] }, { items: ['Text'] }, { items: ['Text'], color: 'orange' },
        { items: ['Text'], style: 'ordered' }, { size: 'big' },
        { items: ['Legacy'], classColor: 'cdxColorOrange', classSize: 'cdxFontSizeBig' },
        { items: ['Explicit'], style: 'unordered', color: 'black', size: 'default',
            classColor: 'cdxColorGreen', classSize: 'cdxFontSizeBig' },
    ]
    const saved = await page.evaluate(async ({ config, inputs }) => {
        const editor = await createEditor(config)
        for (const input of inputs) editor.blocks.insert('list', input)
        const document = await editor.save()
        await editor.render(document)
        return (await editor.save()).blocks.filter(block => block.type === 'list').map(block => block.data)
    }, { config: configured, inputs })
    assert.deepEqual(saved, [
        listData(['']), listData(['Text']), listData(['Text'], 'unordered', 'orange'),
        listData(['Text'], 'ordered'), listData([''], 'unordered', 'black', 'big'),
        listData(['Legacy'], 'unordered', 'orange', 'big'), listData(['Explicit']),
    ])
})

test('Two editors on one page keep independent new-list defaults', async () => {
    await openDefaults()
    const result = await page.evaluate(async config => {
        const a = await createEditor(config)
        const b = await createEditor({ defaultColor: 'orange' })
        const insert = async editor => (await editor.blocks.insert('list', {}).save()).data
        return [await insert(a), await insert(b), await insert(a)]
    }, configured)
    const green = listData([''], 'ordered', 'green', 'big')
    assert.deepEqual(result, [green, listData([''], 'unordered', 'orange'), green])
})

const restricted = { styles: ['unordered'], colors: ['green', 'black'], sizes: ['default'] }
const fixed = { ...restricted, colors: ['black'] }

async function openListMenu(editorIndex = 0) {
    const root = page.locator('.codex-editor').nth(editorIndex)
    await root.locator('.cdx-styled-list li').first().click()
    await root.locator('.ce-toolbar__settings-btn').click()
    const menu = root.locator('.ce-settings .ce-popover__items:visible')
    await menu.locator('[data-item-name="delete"]').waitFor()
    return menu
}

// Include the separator Editor.js inserts before the built-in actions.
const menuLabels = menu => menu.locator(':scope > *').evaluateAll(nodes =>
    nodes.filter(node => !node.dataset.itemName)
        .map(node => node.classList.contains('ce-popover-item-separator') ? '|' : node.textContent))

test('Choices respect custom order, discard invalid entries and prefer allowed defaults', async () => {
    await openDefaults()
    await page.evaluate(async () => {
        window.editor = await createEditor({
            styles: ['unordered', 'bad', 'ordered', 'unordered'],
            colors: ['green', null, 'constructor', 'black', 'green', ['orange']],
            sizes: ['big', 'default', 'big'],
            defaultStyle: 'ordered', defaultColor: 'orange', defaultSize: 'default',
        })
        editor.blocks.insert('list', {})
    })
    await page.locator('.cdx-styled-list li').fill('New')
    const menu = await openListMenu()
    assert.deepEqual(await menuLabels(menu),
        ['Bulleted', 'Numbered', '|', 'Green', 'Black', '|', 'Large size', 'Regular size', '|'])
    assert.deepEqual(await menu.locator('.ce-popover-item--active').allTextContents(), ['Numbered', 'Green', 'Regular size'])
    await menu.getByText('Black', { exact: true }).click()
    assert.deepEqual(await page.evaluate(async () => (await editor.save()).blocks.at(-1).data),
        listData(['New'], 'ordered'))
})

test('Choices distinguish the built-in list default from the configured menu order', async () => {
    await openDefaults()
    const cases = [
        [{ styles: ['ordered', 'unordered'], sizes: ['big', 'default'] }, listData([''], 'ordered', 'black', 'big')],
        [{ styles: ['bad'], colors: [], sizes: 'big' }, listData([''])],
        [{ ...configured, styles: [], colors: ['unknown'], sizes: null }, listData([''], 'ordered', 'green', 'big')],
        [{ ...configured, ...fixed }, listData([''])],
        [{ ...restricted, defaultColor: 'orange' }, listData([''], 'unordered', 'green')],
    ]
    const actual = await page.evaluate(async configs => {
        const results = []
        for (const config of configs) {
            const editor = await createEditor(config)
            results.push((await editor.blocks.insert('list', {}).save()).data)
            editor.destroy()
        }
        return results
    }, cases.map(([config]) => config))
    assert.deepEqual(actual, cases.map(([, expected]) => expected))
})

test('Choices preserve unavailable saved values through read-only mode and change only the selected setting', async () => {
    await openDefaults()
    const saved = listData(['<b>Saved</b>'], 'ordered', 'orange', 'big')
    await page.evaluate(async ({ config, data }) => {
        window.editor = await createEditor(config, { blocks: [{ type: 'list', data }] }, true)
    }, { config: { ...restricted, language: 'ru' }, data: saved })
    assert.equal(await page.locator('ol.cdxColorOrange.cdxFontSizeBig li').innerText(), 'Saved')
    await page.evaluate(() => editor.readOnly.toggle(false))
    const data = () => page.evaluate(async () => (await editor.save()).blocks[0].data)
    assert.deepEqual(await data(), saved)
    const menu = await openListMenu()
    assert.deepEqual(await menuLabels(menu), ['Маркированный', '|', 'Зелёный', 'Чёрный', '|', 'Обычный размер', '|'])
    assert.equal(await menu.locator('.ce-popover-item--active').count(), 0)
    await menu.getByText('Чёрный', { exact: true }).click()
    assert.deepEqual(await data(), listData(saved.items, 'ordered', 'black', 'big'))
    await page.evaluate(async () => editor.render(await editor.save()))
    assert.deepEqual(await data(), listData(saved.items, 'ordered', 'black', 'big'))
})

test('Choices show a single replacement only until selected and leave standard actions accessible', async () => {
    await openDefaults()
    await page.evaluate(async config => {
        window.editor = await createEditor(config, { blocks: [
            { type: 'list', data: { items: ['Saved'], classColor: 'cdxColorOrange', classSize: 'cdxFontSizeBig', style: 'ordered' } },
        ] })
    }, fixed)
    const choose = async (label, labels) => {
        const menu = await openListMenu()
        assert.deepEqual(await menuLabels(menu), labels)
        await menu.getByText(label, { exact: true }).click()
        await menu.waitFor({ state: 'hidden' })
    }
    await choose('Black', ['Bulleted', '|', 'Black', '|', 'Regular size', '|'])
    await choose('Bulleted', ['Bulleted', '|', 'Regular size', '|'])
    await choose('Regular size', ['Regular size', '|'])
    assert.deepEqual(await menuLabels(await openListMenu()), [])
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.evaluate(async () => (await editor.save()).blocks[0].data), listData(['Saved']))
})

test('Choices keep the menus of two editors independent and restore invalid groups', async () => {
    await openDefaults()
    await page.evaluate(async config => {
        const a = await createEditor(config)
        const b = await createEditor({ styles: null, colors: ['bad'], sizes: [] })
        a.blocks.insert('list', {})
        b.blocks.insert('list', {})
    }, restricted)
    assert.deepEqual(await menuLabels(await openListMenu(0)), ['Green', 'Black', '|'])
    await page.keyboard.press('Escape')
    assert.deepEqual(await menuLabels(await openListMenu(1)),
        ['Numbered', 'Bulleted', '|', 'Black', 'Orange', 'Green', '|', 'Regular size', 'Large size', '|'])
})

const listHolders = () => page.locator('body > div:has(> .codex-editor)')
const lightColors = ['rgb(25, 25, 25)', 'rgb(191, 80, 0)', 'rgb(8, 124, 84)']
const darkColors = ['rgb(241, 243, 245)', 'rgb(255, 174, 103)', 'rgb(99, 220, 167)']
const customColors = scheme => [
    'rgb(40, 50, 60)', scheme === 'light' ? 'rgb(160, 70, 20)' : 'rgb(255, 180, 90)', 'rgb(10, 90, 50)',
]

async function styleLists(scheme) {
    await openDefaults()
    const blocks = ['black', 'orange', 'green'].flatMap(color =>
        ['ordered', 'unordered'].map(style => ({
            type: 'list',
            data: listData(['One', 'Two'], style, color, style === 'ordered' ? 'big' : 'default'),
        })))
    await page.evaluate(async ({ scheme, blocks }) => {
        document.body.style.colorScheme = scheme
        window.editor = await createEditor({}, { blocks })
        await createEditor({}, { blocks })
    }, { scheme, blocks })
    await listHolders().first().evaluate(holder => {
        holder.style.cssText = `
            --styled-list-color-black: #28323c;
            --styled-list-color-orange: light-dark(#a04614, #ffb45a);
            --styled-list-color-green: #0a5a32;
            --styled-list-font-size-default: 18px;
            --styled-list-font-size-big: 24px;
            --styled-list-line-height: 1.5;
            --styled-list-indent: 42px;
            --styled-list-item-gap: 7px;
        `
    })
    return blocks.map(block => block.data)
}

async function checkListStyles(holder, palette, custom) {
    const styles = await holder.locator('.cdx-styled-list > *').evaluateAll(lists => lists.map(list => {
        const [first, second] = list.children
        const text = getComputedStyle(first)
        const marker = getComputedStyle(first, '::marker')
        return {
            tag: list.localName, color: text.color, font: text.fontSize,
            markerColor: marker.color, markerFont: marker.fontSize,
            height: parseFloat(text.lineHeight), indent: parseFloat(getComputedStyle(list).paddingInlineStart),
            gap: second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
        }
    }))
    assert.equal(styles.length, 6)
    for (const [index, style] of styles.entries()) {
        const ordered = index % 2 === 0
        const color = palette[Math.floor(index / 2)]
        const font = ordered ? (custom ? 24 : 20) : (custom ? 18 : 16)
        assert.equal(style.tag, ordered ? 'ol' : 'ul')
        assert.equal(style.color, color)
        assert.equal(style.markerColor, color)
        assert.equal(style.font, font + 'px')
        assert.equal(style.markerFont, style.font)
        assert.ok(Math.abs(style.height - font * (custom ? 1.5 : 1.6)) < 0.1)
        assert.ok(Math.abs(style.indent - (custom ? 42 : font * 1.65)) < 0.1)
        assert.ok(Math.abs(style.gap - (custom ? 7 : 0)) < 0.1)
    }
}

for (const scheme of ['light', 'dark']) {
    test(`CSS variables scope text, markers and spacing to one ${scheme} editor across reload and read-only mode`, async () => {
        const original = await styleLists(scheme)
        const defaults = scheme === 'light' ? lightColors : darkColors
        const check = async () => {
            await checkListStyles(listHolders().first(), customColors(scheme), true)
            await checkListStyles(listHolders().last(), defaults, false)
        }
        await check()
        const saved = await page.evaluate(() => editor.save())
        assert.deepEqual(saved.blocks.map(block => block.data), original)
        await page.evaluate(async data => {
            await editor.render(data)
            await editor.readOnly.toggle(true)
        }, saved)
        await check()
        await page.evaluate(() => editor.readOnly.toggle(false))
        await listHolders().first().evaluate(holder => holder.removeAttribute('style'))
        await checkListStyles(listHolders().first(), defaults, false)
        assert.deepEqual(await page.evaluate(async () => (await editor.save()).blocks), saved.blocks)
    })

    test(`CSS variables recolor the ${scheme} settings swatches within their own editor`, async () => {
        await styleLists(scheme)
        const menu = await openListMenu()
        const swatches = menu => menu.locator('.ce-popover-item').filter({ hasText: /^(Black|Orange|Green)$/ })
            .locator('circle').evaluateAll(dots => dots.map(dot => getComputedStyle(dot).fill))
        assert.deepEqual(await swatches(menu), customColors(scheme))
        await listHolders().first().evaluate(holder => holder.style.setProperty('--styled-list-color-green', '#123456'))
        assert.equal((await swatches(menu))[2], 'rgb(18, 52, 86)')
        await menu.getByText('Green', { exact: true }).click()
        await menu.waitFor({ state: 'hidden' })
        assert.equal(await listHolders().first().locator('li').first().evaluate(li => getComputedStyle(li).color), 'rgb(18, 52, 86)')
        assert.deepEqual(await page.evaluate(async () => (await editor.save()).blocks[0].data),
            listData(['One', 'Two'], 'ordered', 'green', 'big'))
        assert.deepEqual(await swatches(await openListMenu(1)), lightColors)
    })
}

test('CSS variables keep empty items one line tall for compact and loose spacing', async () => {
    await openDefaults()
    await page.evaluate(async () => {
        window.editor = await createEditor({}, { blocks: [{ type: 'list', data: { items: [''] } }] })
    })
    for (const [height, expected] of [['1.25', 20], ['36px', 36]]) {
        const row = await listHolders().first().evaluate((holder, height) => {
            holder.style.setProperty('--styled-list-line-height', height)
            const li = holder.querySelector('li')
            const style = getComputedStyle(li)
            return { minimum: style.minHeight, line: style.lineHeight, actual: li.getBoundingClientRect().height }
        }, height)
        assert.equal(row.line, expected + 'px')
        assert.equal(row.minimum, row.line)
        // The placeholder and marker can introduce subpixel rounding in the line box.
        assert.ok(Math.abs(row.actual - expected) < 1)
    }
})

test('12 сочетаний типа, цвета и размера сохраняются без потерь', async () => {
    const colors = {
        black: ['cdxColorBlack', 'rgb(25, 25, 25)'],
        orange: ['cdxColorOrange', 'rgb(191, 80, 0)'],
        green: ['cdxColorGreen', 'rgb(8, 124, 84)'],
    }
    const cases = []
    for (const style of ['ordered', 'unordered']) {
        for (const [color, [classColor]] of Object.entries(colors)) {
            for (const size of ['big', 'default']) {
                const classSize = size === 'big' ? 'cdxFontSizeBig' : 'cdxFontSizeDefault'
                const items = ['Раз', '<b>Два</b>', 'Три']
                cases.push({ type: 'list', data: { style, color, classColor, size, classSize, items } })
            }
        }
    }
    await render(cases)
    const blocks = await save()
    assert.deepEqual(blocks.map(({ type, data }) => ({ type, data })), cases)
    await render(blocks)
    assert.deepEqual(await save(), blocks)
    const view = await page.locator('.cdx-styled-list > *').evaluateAll(nodes =>
        nodes.map(n => [n.localName, getComputedStyle(n).color, getComputedStyle(n).fontSize]))
    assert.deepEqual(view, cases.map(({ data }) => [
        data.style === 'ordered' ? 'ol' : 'ul', colors[data.color][1], data.size === 'big' ? '20px' : '16px',
    ]))
})

test('Панель меняет только выбранный список и обновляет JSON', async () => {
    const original = await save()
    await page.locator('.cdx-styled-list').nth(1).locator('li').first().click()
    assert.deepEqual(await json(), original[1])
    for (const value of ['ordered', 'green', 'default']) {
        await page.click('[value="' + value + '"]')
        await page.waitForSelector('[value="' + value + '"][aria-pressed=true]')
    }
    const updated = await save()
    assert.deepEqual(updated[0], original[0])
    assert.deepEqual(updated[2], original[2])
    assert.deepEqual(updated[1].data, { ...original[2].data, style: 'ordered', items: original[1].data.items })
    assert.deepEqual(await json(), updated[1])
    await page.click('#all')
    assert.deepEqual((await json()).blocks, updated)
    await page.click('#reset')
    await page.click('dialog [value=reset]')
    await page.waitForSelector('.cdxColorOrange')
    assert.deepEqual(await save(), original)
})

test('Меню Editor.js меняет цвет и сохраняет текст', async () => {
    const initial = await json()
    await page.locator('li').first().click()
    await page.click('.ce-toolbar__settings-btn')
    await page.locator('.ce-settings').getByText('Оранжевый', { exact: true }).first().click()
    await page.waitForSelector('.current .cdxColorOrange')
    const [first] = await save()
    assert.deepEqual(first.data, { ...initial.data, color: 'orange', classColor: 'cdxColorOrange' })
    await page.waitForFunction(() => JSON.parse(document.querySelector('code').textContent).data.color === 'orange')
})

test('Enter, Backspace, Delete и переход к абзацу', async () => {
    await page.click('#add')
    const press = key => page.keyboard.press(key)
    const write = text => page.keyboard.insertText(text)
    const items = async () => (await save())[3].data.items
    await write('АБ')
    await press('ArrowLeft')
    await press('Enter')
    await write('В')
    assert.deepEqual(await items(), ['А', 'ВБ'])
    await press('Home')
    await press('Backspace')
    assert.deepEqual(await items(), ['АВБ'])
    await press('End')
    await press('Enter')
    await write('Г')
    await page.locator('.cdx-styled-list').last().locator('li').first().click()
    await press('End')
    await press('Delete')
    assert.deepEqual(await items(), ['АВБГ'])
    await press('End')
    await press('Enter')
    await press('Enter')
    await write('Абзац')
    assert.deepEqual(await items(), ['АВБГ'])
    assert.equal((await save()).at(-1).data.text, 'Абзац')
})

test('Режим просмотра и возврат к редактированию', async () => {
    const before = await save()
    await page.click('#preview')
    await page.waitForSelector('#preview[aria-pressed=true]')
    assert.equal(await page.locator('li[contenteditable=true]').count(), 0)
    assert.equal(await page.isDisabled('#add'), true)
    await page.locator('.cdx-styled-list').last().locator('li').first().click()
    assert.deepEqual(await json(), before[2])
    await page.click('#preview')
    await page.waitForSelector('#preview[aria-pressed=false]')
    assert.equal(await page.locator('li[contenteditable=true]').count(), 8)
    assert.deepEqual(await save(), before)
})

test('Flat List 2.x input and explicit errors for unsupported data', async () => {
    await render([{ type: 'list', data: { style: 'ordered', items: [
        { content: '<b>One</b>', items: [], meta: {} },
        { content: 'Two', items: [], meta: {} },
    ] } }])
    assert.deepEqual((await save())[0].data.items, ['<b>One</b>', 'Two'])
    const rejected = await page.evaluate(async () => {
        const { readListItems } = await import('/list-plugin.ts')
        return [
            { items: [{ content: 'Outer', items: [{ content: 'Inner' }] }] },
            { style: 'checklist', items: [] },
            { items: [null] },
        ].map(input => {
            try { readListItems(input); return false }
            catch (error) { return error instanceof TypeError }
        })
    })
    assert.deepEqual(rejected, [true, true, true])
})

test('Legacy class names and inline formatting survive a round trip', async () => {
    await render([{ type: 'list', data: {
        classColor: 'cdxColorGreen', classSize: 'cdxFontSizeBig',
        items: ['<b>Bold</b> <i>italic</i>', '<a href="https://example.com/">Link</a>', 'A<br>B'],
    } }])
    const blocks = await save()
    assert.equal(blocks[0].data.color, 'green')
    assert.equal(blocks[0].data.size, 'big')
    assert.deepEqual(blocks[0].data.items, [
        '<b>Bold</b> <i>italic</i>', '<a href="https://example.com/">Link</a>', 'A<br>B',
    ])
    await render(blocks)
    assert.deepEqual(await save(), blocks)
})

const readyDemo = () => page.waitForSelector('body:not([inert]) #editor .current li')
async function changeSetting(selector, value) {
    if (value) await page.selectOption(selector, value)
    else await page.click(selector)
    await readyDemo()
}

test('Demo settings change new lists, preserve existing data and generate matching code', async () => {
    const original = await save()
    await page.click('#settings-tab')
    const snippet = page.locator('#config-code')
    const initial = await snippet.textContent()
    assert.ok(!initial.includes('config:'))
    await changeSetting('#defaultStyle', 'ordered')
    await changeSetting('#defaultColor', 'green')
    await changeSetting('#defaultSize', 'big')
    assert.deepEqual(await save(), original)
    assert.deepEqual(await json(), original[0])
    assert.equal(await snippet.textContent(), [
        'list: {', '  class: ListPlugin,', '  inlineToolbar: true,', '  config: {',
        "    defaultStyle: 'ordered',", "    defaultColor: 'green',", "    defaultSize: 'big',", '  },', '},',
    ].join('\n'))
    await page.click('#add')
    await page.keyboard.insertText('New list')
    const updated = await save()
    assert.deepEqual(updated.slice(0, 3), original)
    assert.deepEqual(updated[3].data, listData(['New list'], 'ordered', 'green', 'big'))
    await changeSetting('#reset-settings')
    assert.equal(await snippet.textContent(), initial)
    assert.deepEqual(await save(), updated)
    await page.click('#add')
    assert.deepEqual((await save()).at(-1).data, listData(['']))
})

test('Demo menu controls enforce order, fallback and a single replacement in both toolbars', async () => {
    const original = await save()
    await page.click('#settings-tab')
    await page.click('[data-group=color]')
    await changeSetting('#options > div:last-child button:first-of-type')
    await changeSetting('#options input[value=black]')
    assert.equal(await page.inputValue('#defaultColor'), 'green')
    assert.deepEqual(await page.locator('#workspace [data-field=color]:visible').evaluateAll(nodes => nodes.map(n => n.value)),
        ['green', 'orange'])
    assert.match(await page.textContent('#config-code'), /colors: \['green', 'orange'\]/)
    assert.deepEqual(await menuLabels(await openListMenu()),
        ['Нумерованный', 'Маркированный', '|', 'Зелёный', 'Оранжевый', '|', 'Обычный размер', 'Крупный размер', '|'])
    await page.keyboard.press('Escape')
    await changeSetting('#options input[value=orange]')
    assert.equal(await page.isDisabled('#options input[value=green]'), true)
    await page.click('[data-group=style]')
    await changeSetting('#options input[value=unordered]')
    await page.click('[data-group=size]')
    await changeSetting('#options input[value=big]')
    assert.deepEqual(await save(), original)
    assert.equal(await page.locator('#workspace [data-field]:visible').count(), 1)
    await page.click('#workspace button[value=green]')
    await page.waitForSelector('#fixed')
    assert.deepEqual(await menuLabels(await openListMenu()), [])
    await page.keyboard.press('Escape')
    await page.click('#add')
    assert.deepEqual((await save()).at(-1).data, listData([''], 'ordered', 'green'))
    await changeSetting('#reset-settings')
    assert.equal(await page.locator('#workspace [data-field]:visible').count(), 7)
})

test('Demo copies code, scoped CSS and live JSON separately and resets the preset', async () => {
    await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
    })
    const original = await save()
    await page.click('#settings-tab')
    await changeSetting('#defaultColor', 'orange')
    await page.click('#preset')
    const styles = () => page.locator('#workspace').evaluate(root => {
        const second = root.querySelector('li + li')
        return [
            getComputedStyle(root.querySelector('.cdxColorGreen li')).color,
            getComputedStyle(root.querySelector('[data-field=color][value=green]'), '::after').backgroundColor,
            getComputedStyle(root.querySelector('.cdxFontSizeBig')).fontSize,
            getComputedStyle(second).marginBlockStart,
        ]
    })
    assert.deepEqual(await styles(), ['rgb(124, 58, 237)', 'rgb(124, 58, 237)', '24px', '8px'])
    assert.deepEqual(await save(), original)
    for (const [button, source] of [['#copy-config', '#config-code'], ['#copy-css', '#css-code'], ['#copy', '#json']]) {
        if (button === '#copy') await page.click('#json-tab')
        await page.click(button)
        await page.waitForFunction(source => window.copied === document.querySelector(source).textContent, source)
    }
    assert.deepEqual(JSON.parse(await page.evaluate(() => window.copied)), original[0])
    await page.click('#settings-tab')
    await changeSetting('#reset-settings')
    assert.equal(await page.isVisible('#css-code'), false)
    assert.deepEqual(await styles(), ['rgb(8, 124, 84)', 'rgb(8, 124, 84)', '20px', '3px'])
})

for (const width of [1280, 360]) {
    test(`Demo keeps edits, settings and preview across language changes at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 800 })
        await page.locator('.current li').first().fill('Мой список <notes>')
        const original = await save()
        await page.focus('#json-tab')
        await page.keyboard.press('ArrowRight')
        await changeSetting('#defaultSize', 'big')
        await page.click('#preset')
        await page.click('#preview')
        await page.waitForSelector('#preview[aria-pressed=true]')
        for (const lang of ['en', 'ru']) {
            await changeSetting('#language')
            assert.equal(await page.getAttribute('html', 'lang'), lang)
            assert.equal(await page.textContent('#settings-tab'), lang === 'en' ? 'Settings' : 'Настройки')
            assert.equal(await page.inputValue('#defaultSize'), 'big')
            assert.equal(await page.isChecked('#preset'), true)
            assert.equal(await page.isDisabled('#add'), true)
            assert.equal(await page.locator('[contenteditable=true]').count(), 0)
            assert.equal(await page.locator('.current li').first().innerText(), 'Мой список <notes>')
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        }
        await page.click('#preview')
        await page.waitForSelector('#preview[aria-pressed=false]')
        assert.deepEqual(await save(), original)
        await page.click('#reset')
        await page.click('dialog [value=reset]')
        await page.waitForSelector('li:text("Прогуляться по Каракёю")')
        assert.equal(await page.inputValue('#defaultSize'), 'big')
        assert.equal(await page.isChecked('#preset'), true)
    })
}

test('English mobile demo, settings and live output', async () => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.click('#language')
    await page.waitForSelector('html[lang=en] .current li')
    assert.equal(await page.locator('#preview span').textContent(), 'Preview')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.equal((await json()).data.items[1], 'Cross Galata Bridge')
    await page.click('#add')
    await page.keyboard.insertText('New list item')
    await page.waitForFunction(() => JSON.parse(document.querySelector('code').textContent).data.items[0] === 'New list item')
    await page.click('[aria-label="Orange"]')
    await page.waitForSelector('.current .cdxColorOrange')
})

const loadList = items => render([{ type: 'list', data: { style: 'ordered', color: 'green', size: 'big', items } }])
const items = async () => (await save())[0].data.items
const press = key => page.keyboard.press(key)
async function caret(index, ...keys) {
    await page.locator('.cdx-styled-list li').nth(index).click()
    for (const key of keys) await press(key)
}
async function paste(text, html = '') {
    await page.evaluate(([text, html]) => {
        const data = new DataTransfer()
        data.setData('text/plain', text)
        if (html) data.setData('text/html', html)
        // Firefox ignores clipboardData passed to synthetic ClipboardEvent constructors.
        const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
        Object.defineProperty(event, 'clipboardData', { value: data })
        document.activeElement.dispatchEvent(event)
    }, [text, html])
}

test('Undo split before undoing previous typing, then redo and branch', async () => {
    await loadList(['ABC', 'DEF'])
    await caret(0, 'End', 'x', 'Enter', 'g')
    await press('Control+z')
    assert.deepEqual(await items(), ['ABCx', '', 'DEF'])
    await press('Control+z')
    assert.deepEqual(await items(), ['ABCx', 'DEF'])
    await press('Control+z')
    assert.deepEqual(await items(), ['ABC', 'DEF'])
    await press('Control+y')
    await press('Control+Shift+z')
    assert.deepEqual(await items(), ['ABCx', '', 'DEF'])
    await press('q')
    await press('Control+y')
    assert.deepEqual(await items(), ['ABCx', 'q', 'DEF'])
})

test('Undo and redo both merge directions without losing inline formatting', async () => {
    for (const backwards of [true, false]) {
        const original = ['Left', '<b>Right</b>', 'Last']
        await loadList(original)
        if (backwards) await caret(1, 'Home', 'Backspace')
        else await caret(0, 'End', 'Delete')
        assert.deepEqual(await items(), ['Left<b>Right</b>', 'Last'])
        await press('Control+z')
        assert.deepEqual(await items(), original)
        await press('Control+Shift+z')
        assert.deepEqual(await items(), ['Left<b>Right</b>', 'Last'])
    }
})

test('Shift+Enter survives typing, undo, redo and reload', async () => {
    await loadList(['ABC', 'DEF'])
    await caret(0, 'End', 'Shift+Enter', 'g')
    assert.deepEqual(await items(), ['ABC<br>g', 'DEF'])
    await press('Control+z')
    await press('Control+z')
    assert.deepEqual(await items(), ['ABC', 'DEF'])
    await press('Control+y')
    await press('Control+y')
    await render(await save())
    assert.deepEqual(await items(), ['ABC<br>g', 'DEF'])
    await page.locator('.cdx-styled-list li').nth(1).evaluate(row => {
        row.focus()
        getSelection().collapse(row.firstChild, 1)
    })
    await press('Shift+Enter')
    assert.equal((await items())[1], 'D<br>EF')
})

test('Splitting bold text keeps the caret in the bold run', async () => {
    await loadList(['<b>ABC</b>', 'DEF'])
    await caret(0, 'Home', 'ArrowRight', 'Enter', 'x')
    assert.deepEqual(await items(), ['<b>A</b>', '<b>xBC</b>', 'DEF'])
    await press('Control+z')
    await press('Control+z')
    assert.deepEqual(await items(), ['<b>ABC</b>', 'DEF'])
    await press('q')
    assert.equal((await items())[0], '<b>AqBC</b>')
})

test('Paste plain lines into a selection in one list, undo and redo atomically', async () => {
    await loadList(['AxB', 'End'])
    await caret(0, 'Home', 'ArrowRight', 'Shift+ArrowRight')
    await paste('One\r\n<two>\r\nThree\r\n')
    await press('x')
    const blocks = await save()
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].data.color, 'green')
    assert.deepEqual(await items(), ['AOne', '&lt;two&gt;', 'ThreexB', 'End'])
    await press('Control+z')
    await press('Control+z')
    assert.deepEqual(await items(), ['AxB', 'End'])
    await press('Control+y')
    assert.deepEqual(await items(), ['AOne', '&lt;two&gt;', 'ThreeB', 'End'])
})

test('Paste HTML list as sanitized formatted items, retaining surrounding text', async () => {
    await loadList(['AB', 'End'])
    await caret(0, 'Home', 'ArrowRight')
    await paste('One\nTwo', '<ul><li><b>One</b></li><li><i style="color:red">Two</i></li></ul>')
    assert.deepEqual(await items(), ['A<b>One</b>', '<i>Two</i>B', 'End'])
    assert.equal((await save()).length, 1)
    await render(await save())
    assert.deepEqual(await items(), ['A<b>One</b>', '<i>Two</i>B', 'End'])
})

test('Relative links and safe schemes round-trip, unsupported schemes are stripped', async () => {
    const links = ['docs/first', './here', '../there', '/root', '#part', '?lang=en', 'https://example.org/', 'mailto:a@example.org', 'tel:123']
    const contents = links.map(href => `<a href="${href}">text</a>`)
    await loadList([...contents, '<a href="unknown:unsupported">plain</a>'])
    const expected = [...contents, 'plain']
    assert.deepEqual(await items(), expected)
    await render(await save())
    assert.deepEqual(await items(), expected)
})

test('Dark color scheme on the editor changes all list colors without changing JSON', async () => {
    const original = await save()
    const colors = () => page.locator('.cdx-styled-list li:first-child').evaluateAll(nodes =>
        nodes.map(n => [getComputedStyle(n).color, getComputedStyle(n, '::marker').color]))
    const light = await colors()
    await page.locator('#editor').evaluate(el => el.style.colorScheme = 'dark')
    const dark = await colors()
    for (const [index, [text, marker]] of dark.entries()) {
        assert.notEqual(text, light[index][0])
        assert.equal(text, marker)
    }
    await page.locator('#editor').evaluate(el => el.style.colorScheme = 'light')
    assert.deepEqual(await colors(), light)
    assert.deepEqual(await save(), original)
})

test('Undo after returning from a paragraph never changes that paragraph', async () => {
    await loadList(['ABC', 'DEF'])
    await caret(1, 'End', 'Enter', 'Enter', 'q')
    await caret(0, 'End', 'Control+z')
    assert.deepEqual(await items(), ['ABC', 'DEF', ''])
    await press('Control+z')
    assert.deepEqual(await items(), ['ABC', 'DEF'])
    assert.equal((await save())[1].data.text, 'q')
})

test('Mixed HTML and nested pasted lists retain each line only once', async () => {
    await loadList([''])
    await caret(0, 'Home')
    await paste('One\nTwo\nThree\nFour', '<p>One</p><ol><li>Two<ul><li>Three</li></ul></li></ol><p>Four</p>')
    assert.deepEqual(await items(), ['One', 'Two', 'Three', 'Four'])
})

test('Trailing soft breaks survive repeated saves without accumulating filler tags', async () => {
    await loadList(['ABC', ''])
    await caret(0, 'End', 'Shift+Enter', 'Shift+Enter')
    await caret(1, 'Home', 'Shift+Enter')
    for (let i = 0; i < 3; i++) {
        assert.deepEqual(await items(), ['ABC<br><br>', '<br>'])
        await render(await save())
    }
})

test('Undo stays local to the active list, including non-Latin and Command shortcuts', async () => {
    const original = await save()
    await caret(0, 'End', 'Enter')
    const second = page.locator('.cdx-styled-list').nth(1).locator('li').first()
    await second.click()
    await press('End')
    await press('Enter')
    await page.keyboard.press('Meta+z')
    assert.deepEqual((await save())[1], original[1])
    assert.equal((await save())[0].data.items.length, 4)
    await page.locator('.cdx-styled-list li').first().evaluate(row => {
        row.focus()
        row.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'я', code: 'KeyZ', ctrlKey: true, cancelable: true, bubbles: true,
        }))
    })
    assert.deepEqual(await save(), original)
})
