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
