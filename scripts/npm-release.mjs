import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const packageName = 'editorjs-styled-list'
const repository = 'webdevmurad/editorjs-styled-list'
const registry = 'https://registry.npmjs.org/'

export function checkRelease({ event, action, release, manifest, sha, ref, main, tag, runs }) {
    assert.equal(event, 'release')
    assert.equal(action, 'published')
    assert(release.published_at && !release.draft && !release.prerelease, 'Expected a published stable release.')
    assert.equal(manifest.name, packageName)
    assert.match(manifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Expected a stable version.')
    assert.equal(release.tag_name, `v${manifest.version}`)
    assert.equal(ref, `refs/tags/${release.tag_name}`)
    assert.equal(tag, sha, 'The release tag moved.')
    assert.equal(main, sha, 'Release must point to the current main commit.')
    const latest = runs.find(run => run.path === '.github/workflows/test.yml' &&
        run.head_sha === sha && run.event === 'push' && run.head_branch === 'main')
    assert(latest?.status === 'completed' && latest.conclusion === 'success', 'Tests must pass on this main commit.')
}

export function publicationMode(metadata, version, integrity) {
    assert.equal(metadata?.name, packageName, 'Expected the existing npm package.')
    assert(metadata.versions && Object.keys(metadata.versions).length, 'Missing npm versions.')
    if (!Object.hasOwn(metadata.versions, version)) return 'publish'
    assert.equal(metadata.versions[version].dist.integrity, integrity, 'The existing npm archive differs from the release.')
    return 'skip'
}

function digest(path) {
    return 'sha512-' + createHash('sha512').update(readFileSync(path)).digest('base64')
}

export function verifyArchive(path, manifest, expected) {
    assert.equal(digest(path), expected, 'Release archive changed after the build.')
    const packed = JSON.parse(execFileSync('tar', ['-xOzf', path, 'package/package.json'], { encoding: 'utf8' }))
    assert.equal(packed.name, packageName)
    assert.equal(packed.version, manifest.version)
    assert.equal(packed.repository.url, `git+https://github.com/${repository}.git`)
    assert.equal(packed.publishConfig.registry, registry)
}

function gh(...args) {
    return execFileSync('gh', args, { encoding: 'utf8' })
}

function api(path) {
    return JSON.parse(gh('api', `repos/${repository}/${path}`))
}

async function run(command) {
    assert(['attach', 'prepare'].includes(command), 'Expected attach or prepare.')
    const env = process.env
    assert.equal(env.GITHUB_REPOSITORY, repository)
    const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'))
    const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
    const release = api(`releases/${event.release.id}`)
    assert.equal(release.tag_name, event.release.tag_name)
    const sha = env.GITHUB_SHA
    const tag = release.tag_name
    // Recheck the live tag, main and CI in both jobs, including on a failed-job retry.
    checkRelease({
        event: env.GITHUB_EVENT_NAME, action: event.action, release, manifest, sha, ref: env.GITHUB_REF,
        main: api('branches/main').commit.sha,
        tag: api(`commits/refs/tags/${encodeURIComponent(tag)}`).sha,
        runs: api(`actions/workflows/test.yml/runs?branch=main&event=push&head_sha=${sha}`).workflow_runs,
    })

    const archive = `${packageName}-${manifest.version}.tgz`
    const output = line => appendFileSync(env.GITHUB_OUTPUT, line + '\n')
    let integrity = env.ARCHIVE_INTEGRITY
    if (command === 'attach') {
        const built = join(env.RUNNER_TEMP, archive)
        integrity = digest(built)
        if (!release.assets.some(asset => asset.name === archive)) {
            verifyArchive(built, manifest, integrity)
            gh('release', 'upload', tag, built, '--repo', repository)
        }
    }

    // Never overwrite an existing asset or rebuild it in the OIDC job.
    gh('release', 'download', tag, '--repo', repository, '--pattern', archive)
    verifyArchive(archive, manifest, integrity)
    if (command === 'attach') {
        output(`integrity=${integrity}`)
        return
    }

    const response = await fetch(registry + packageName, { signal: AbortSignal.timeout(30000) })
    assert(response.ok, `npm registry returned HTTP ${response.status}`)
    const mode = publicationMode(await response.json(), manifest.version, integrity)
    console.log(mode === 'skip' ? 'Identical version already on npm. Skipping publication.' : 'Verified new version.')
    output(`archive=${archive}`)
    output(`mode=${mode}`)
}

if (import.meta.filename === process.argv[1]) await run(process.argv[2])
