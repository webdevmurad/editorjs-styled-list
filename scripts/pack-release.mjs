import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const [target = 'artifacts', expected] = process.argv.slice(2)
const fromRegistry = target === '--from-npm'
assert(target, 'Usage: npm run pack:release -- <output-directory> [release-tag]')

const root = process.cwd()
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const npm = process.env.npm_execpath
assert(npm, 'Run this script with npm run pack:release.')
if (fromRegistry) {
    assert.match(expected, /^sha512-[A-Za-z0-9+/]{86}==$/, 'Pass the verified archive integrity to npm run verify:npm.')
} else if (expected !== undefined) {
    assert.equal(expected, `v${manifest.version}`, 'Release tag must match the package version.')
}

const tempRoot = resolve(tmpdir())
const temporaryDirectory = mkdtempSync(join(tempRoot, 'editorjs-styled-list-release-'))
const archiveName = `${manifest.name}-${manifest.version}.tgz`
const archive = join(temporaryDirectory, archiveName)
const consumer = join(temporaryDirectory, 'consumer')

function runNode(args, cwd) {
    execFileSync(process.execPath, args, { cwd, stdio: 'inherit' })
}

try {
    if (!fromRegistry) {
        runNode([npm, 'pack', '--ignore-scripts', '--pack-destination', temporaryDirectory], root)
    }

    mkdirSync(consumer)
    writeFileSync(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
    const editorJs = `@editorjs/editorjs@${manifest.devDependencies['@editorjs/editorjs']}`
    const source = fromRegistry ? `${manifest.name}@${manifest.version}` : archive
    const options = fromRegistry ? ['--prefer-online', '--package-lock=true'] : []
    runNode([npm, 'install', '--ignore-scripts', '--no-audit', '--no-fund', ...options, editorJs, source], consumer)
    if (fromRegistry) {
        const lock = JSON.parse(readFileSync(join(consumer, 'package-lock.json'), 'utf8'))
        assert.equal(lock.packages[`node_modules/${manifest.name}`].integrity, expected, 'Installed npm archive differs from the release asset.')
    }

    const installedRoot = join(consumer, 'node_modules', manifest.name)
    const installed = JSON.parse(readFileSync(join(installedRoot, 'package.json'), 'utf8'))
    assert.equal(installed.name, manifest.name)
    assert.equal(installed.version, manifest.version, 'Installed package version differs from the release version.')
    for (const path of ['index.html', 'demo', 'tests', 'dist-demo', '.github', 'list-plugin.ts']) {
        assert(!existsSync(join(installedRoot, path)), `Unexpected demo files in the package: ${path}`)
    }
    const entries = {
        'JavaScript export': installed.exports?.['.']?.import,
        'TypeScript declaration': installed.types,
        'TypeScript export': installed.exports?.['.']?.types,
        'Stylesheet export': installed.exports?.['./style.css'],
    }
    for (const [label, path] of Object.entries(entries)) {
        assert(path && statSync(join(installedRoot, path), { throwIfNoEntry: false })?.isFile(), `Missing ${label}: ${path}`)
    }

    writeFileSync(join(consumer, 'smoke.mjs'), `
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ListPlugin, readListItems } from 'editorjs-styled-list'

assert.deepEqual(readListItems({items: [{ content: 'One', items: [] }]}), ['One'])
assert.equal(typeof ListPlugin, 'function')
const stylesheet = new URL(import.meta.resolve('editorjs-styled-list/style.css'))
assert(readFileSync(stylesheet, 'utf8').trim(), 'The exported stylesheet is empty.')
`)
    runNode(['smoke.mjs'], consumer)

    // The local archive can expose new options before the published package does.
    writeFileSync(join(consumer, 'smoke.ts'), `
import type { EditorConfig } from '@editorjs/editorjs'
import { ListPlugin, readListItems, type ListPluginConfig, type ListData } from 'editorjs-styled-list'
const config: ListPluginConfig = { language: 'en', placeholder: 'Item' }
${fromRegistry ? '' : `
const defaults: ListPluginConfig = { defaultStyle: 'ordered', defaultColor: 'green', defaultSize: 'big' }
const choices: ListPluginConfig = { styles: ['unordered'], colors: ['green', 'black'], sizes: ['default'] } as const
// @ts-expect-error Only the built-in list types are available.
choices.styles = ['checklist']
// @ts-expect-error The palette accepts an array of built-in colors.
choices.colors = ['green', 'red']
// @ts-expect-error Sizes must be an array.
choices.sizes = 'big'
// @ts-expect-error List styles use the saved style codes.
defaults.defaultStyle = 'numbered'
// @ts-expect-error Only built-in colors are supported.
defaults.defaultColor = 'red'
// @ts-expect-error The larger size is named big.
defaults.defaultSize = 'large'
`}
const editor: EditorConfig = { tools: { list: { class: ListPlugin, config } } }
const data: Partial<ListData> = { color: 'green', size: 'big', style: 'ordered', items: ['One'] }
const items: string[] = readListItems(data)
// @ts-expect-error Arbitrary values are not accepted as list colors.
const unknownColor: ListData['color'] = 'ultraviolet'
`)
    const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc')
    runNode([tsc, '--noEmit', '--strict', '--module', 'ESNext', '--moduleResolution', 'Bundler', '--target', 'ES2022', 'smoke.ts'], consumer)

    if (fromRegistry) {
        console.log(`Verified clean installation of ${source} from npm.`)
    } else {
        mkdirSync(target, { recursive: true })
        const destination = resolve(target, archiveName)
        copyFileSync(archive, destination)
        console.log(`Verified clean installation of ${archiveName}. Archive: ${destination}`)
    }
} finally {
    assert.equal(dirname(temporaryDirectory), tempRoot)
    rmSync(temporaryDirectory, { recursive: true, force: true })
}
