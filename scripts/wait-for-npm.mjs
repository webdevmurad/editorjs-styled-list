import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const deadlineMs = 5 * 60_000
const retryableStatuses = new Set([404, 408, 429, 500, 502, 503, 504])
const retryableCodes = new Set([
    'EAI_AGAIN', 'ECONNRESET', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
])

async function checkVersion(version, integrity, request, timeout) {
    const response = await request('https://registry.npmjs.org/editorjs-styled-list', {
        cache: 'no-store',
        signal: AbortSignal.timeout(timeout),
    })
    if (!response.ok) {
        await response.body?.cancel()
        if (retryableStatuses.has(response.status)) return `HTTP ${response.status}`
        throw new Error(`npm registry returned HTTP ${response.status}`)
    }

    // The registry can still list only older versions after accepting a publish.
    const metadata = await response.json()
    assert.equal(metadata.name, 'editorjs-styled-list')
    const { versions } = metadata
    assert(versions && typeof versions === 'object' && !Array.isArray(versions), 'Invalid npm versions.')
    if (!Object.hasOwn(versions, version)) return 'version not listed yet'
    const entry = versions[version]
    assert.equal(entry.name, metadata.name)
    assert.equal(entry.version, version)
    assert.equal(entry.dist.integrity, integrity, 'The npm archive differs from the GitHub release asset.')
}

export async function waitForNpm(version, integrity, {
    request = fetch, now = () => performance.now(), delay = sleep, log = console.log,
} = {}) {
    const started = now()
    const elapsed = () => now() - started
    const name = `editorjs-styled-list@${version}`
    let attempts = 0

    while (true) {
        const remaining = Math.ceil(deadlineMs - elapsed())
        if (remaining <= 0) break
        attempts++
        let pending
        try {
            pending = await checkVersion(version, integrity, request, Math.min(15_000, remaining))
        } catch (error) {
            if (error.name === 'TimeoutError') pending = 'request timed out'
            else if (retryableCodes.has(error.cause?.code)) pending = error.cause.code
            else {
                log(`${name} (attempt ${attempts}, ${(elapsed() / 1000).toFixed(1)}s): verification failed`)
                throw error
            }
        }

        const spent = elapsed()
        if (spent >= deadlineMs) break
        log(`${name} (attempt ${attempts}, ${(spent / 1000).toFixed(1)}s): ${pending ?? 'available'}`)
        if (!pending) return
        await delay(Math.min(5000, deadlineMs - spent))
    }

    throw new Error(`Timed out waiting for ${name} after ${attempts} attempts in ${(elapsed() / 1000).toFixed(1)}s. ` +
        'Re-run the failed verify-npm job when the version is available. Do not publish again.')
}

if (import.meta.filename === process.argv[1]) {
    const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'))
    assert.equal(name, 'editorjs-styled-list')
    assert.equal(process.env.RELEASE_TAG, `v${version}`)
    assert.match(process.env.ARCHIVE_INTEGRITY, /^sha512-[A-Za-z0-9+/]{86}==$/, 'Expected the release archive SHA-512.')
    await waitForNpm(version, process.env.ARCHIVE_INTEGRITY)
}
