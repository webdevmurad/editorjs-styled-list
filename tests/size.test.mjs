import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { checkBudget, measureOutput } from '../scripts/size/measure.mjs'

test('5 KiB gzip is inclusive, one extra byte fails', () => {
    checkBudget(5120)
    assert.throws(() => checkBudget(5121), /exceeds the gzip budget by 1 bytes?/)
})

test('All JS and CSS assets are compressed separately, missing outputs fail', () => {
    const chunks = ['one', 'two'].map(code => ({ type: 'chunk', code }))
    const css = { type: 'asset', source: 'li { color: green }', fileName: 'list.css' }
    const gzip = source => gzipSync(source, { level: 9 }).length
    const output = measureOutput([...chunks, css, { type: 'asset', fileName: 'ignored.map' }], { requireCss: true })
    assert.deepEqual(output, {
        js: gzip('one') + gzip('two'), css: gzip(css.source),
        total: gzip('one') + gzip('two') + gzip(css.source),
    })
    assert.throws(() => measureOutput(chunks, { requireCss: true }), /CSS/)
    assert.throws(() => measureOutput([css]), /JavaScript/)
})
