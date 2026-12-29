import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await preview({
    build: { outDir: 'dist-demo' },
    preview: { host: '127.0.0.1', port: 0 },
})
let browser
try {
    browser = await chromium.launch()
    await mkdir('assets', { recursive: true })
    for (const lang of ['en', 'ru']) {
        const page = await browser.newPage({ viewport: { width: 1240, height: 800 } })
        await page.goto(server.resolvedUrls.local[0] + '?lang=' + lang)
        await page.waitForSelector('html[lang=' + lang + '] .current li')
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.locator('.cdx-styled-list').count(), 3)
        await page.screenshot({path: 'assets/demo-' + lang + '.png', fullPage: true})
        await page.click('[value=green]')
        await page.waitForSelector('.current .cdxColorGreen')
        assert.equal(JSON.parse(await page.locator('code').textContent()).data.color, 'green')
        await page.close()
    }
} finally {
    await browser?.close()
    await server.close()
}
