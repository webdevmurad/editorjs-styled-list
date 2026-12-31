import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { checkRelease, publicationMode, verifyArchive } from '../scripts/npm-release.mjs'

const manifest = {
    name: 'editorjs-styled-list', version: '1.2.3',
    repository: { url: 'git+https://github.com/webdevmurad/editorjs-styled-list.git' },
    publishConfig: { registry: 'https://registry.npmjs.org/' },
}
const release = { published_at: '2026-01-01', tag_name: 'v1.2.3', draft: false, prerelease: false }
const tests = {
    path: '.github/workflows/test.yml', head_sha: 'abc', event: 'push', head_branch: 'main',
    status: 'completed', conclusion: 'success',
}
const valid = {
    event: 'release', action: 'published', release, manifest, ref: 'refs/tags/v1.2.3',
    sha: 'abc', main: 'abc', tag: 'abc', runs: [tests],
}

test('only publication of a stable GitHub Release allows npm publishing', () => {
    checkRelease(valid)
    for (const change of [
        { event: 'push' }, { event: 'pull_request' }, { event: 'workflow_dispatch' }, { action: 'edited' },
        { release: { ...release, draft: true } }, { release: { ...release, prerelease: true } },
        { release: { ...release, published_at: null } },
        { manifest: { ...manifest, name: 'other-package' } },
        { manifest: { ...manifest, version: '1.2.4' } },
        { main: 'def' }, { tag: 'def' }, { ref: 'refs/heads/main' },
    ]) {
        assert.throws(() => checkRelease({ ...valid, ...change }), assert.AssertionError)
    }
    for (const version of ['1.2.3-rc.1', '1.2.3+build', '01.2.3']) {
        assert.throws(() => checkRelease({
            ...valid, release: { ...release, tag_name: `v${version}` },
            manifest: { ...manifest, version }, ref: `refs/tags/v${version}`,
        }), /stable version/)
    }
})

test('only the latest completed, successful Tests push on this main commit counts', () => {
    assert.throws(() => checkRelease({ ...valid, runs: [] }), /Tests must pass/)
    for (const change of [
        { head_sha: 'old' }, { event: 'pull_request' }, { head_branch: 'dev' },
        { path: '.github/workflows/release.yml' }, { status: 'in_progress' }, { conclusion: 'cancelled' },
    ]) {
        assert.throws(() => checkRelease({ ...valid, runs: [{ ...tests, ...change }] }), /Tests must pass/)
    }
    const failed = { ...tests, conclusion: 'failure' }
    assert.throws(() => checkRelease({ ...valid, runs: [failed, tests] }), /Tests must pass/)
})

test('retry skips only an identical version and fails on unexpected registry data', () => {
    const versions = { '1.2.3': { dist: { integrity: 'original' } } }
    const metadata = { name: manifest.name, versions }
    assert.equal(publicationMode(metadata, '1.2.4', 'new'), 'publish')
    assert.equal(publicationMode(metadata, '1.2.3', 'original'), 'skip')
    assert.throws(() => publicationMode(metadata, '1.2.3', 'changed'), /differs/)
    for (const data of [null, { name: 'other', versions }, { name: manifest.name, versions: {} }]) {
        assert.throws(() => publicationMode(data, '1.2.3', 'original'), assert.AssertionError)
    }
})

test('the downloaded tarball must match the build, package identity and registry', t => {
    const dir = mkdtempSync(join(tmpdir(), 'styled-list-release-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    mkdirSync(join(dir, 'package'))
    const path = join(dir, 'archive.tgz')
    function pack(data) {
        writeFileSync(join(dir, 'package', 'package.json'), JSON.stringify(data))
        execFileSync('tar', ['-czf', 'archive.tgz', 'package/package.json'], { cwd: dir })
        return 'sha512-' + createHash('sha512').update(readFileSync(path)).digest('base64')
    }
    const original = pack(manifest)
    verifyArchive(path, manifest, original)
    assert.throws(() => verifyArchive(path, manifest, 'different'), /changed after the build/)
    for (const change of [
        { name: 'other' }, { version: '1.2.4' }, { repository: { url: 'other' } },
        { publishConfig: { registry: 'https://example.invalid/' } },
    ]) {
        const integrity = pack({ ...manifest, ...change })
        assert.throws(() => verifyArchive(path, manifest, integrity), assert.AssertionError)
    }
})
