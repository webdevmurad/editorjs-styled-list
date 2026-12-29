import { build } from 'vite'
import { budget, checkBudget, measureOutput } from './measure.mjs'

async function measure(input, options) {
    // Use application defaults so Vite bundles runtime dependencies such as the icon library.
    const { output } = await build({
        configFile: false,
        publicDir: false,
        logLevel: 'warn',
        build: {
            write: false,
            reportCompressedSize: false,
            rollupOptions: { input },
        },
    })
    return measureOutput(output, options)
}

function format(bytes) {
    return `${bytes} bytes (${(bytes / 1024).toFixed(2)} KiB)`
}

const editor = await measure('scripts/size/editor.js')
const list = await measure('scripts/size/list.js', { requireCss: true })
const increase = list.total - editor.total

console.log('Production bundle size (gzip level 9)')
console.log('Editor.js:           ', format(editor.total))
console.log('Editor.js + Styled List: ', format(list.total))
console.log('Added JavaScript:    ', format(list.js - editor.js))
console.log('Added CSS:           ', format(list.css - editor.css))
console.log('Total increase:      ', format(increase))
console.log('Budget:              ', format(budget))
checkBudget(increase)
console.log('Remaining:           ', format(budget - increase))
