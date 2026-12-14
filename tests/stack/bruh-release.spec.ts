import {mkdtempSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {assetName, assetUrl, checksumOf, latestBruhTag, releaseTag, verifyChecksum} from '../../support/bruh'
import {expect, test} from '../../support/fixtures'

const hash = 'a'.repeat(64)
const hashB = 'b'.repeat(64)

test.describe('resolving the released bruh', () => {
  test.describe('the asset name', () => {
    const cases: [string, string, string][] = [
      ['linux', 'x64', 'bruh-linux-amd64'],
      ['darwin', 'arm64', 'bruh-darwin-arm64'],
      ['win32', 'x64', 'bruh-windows-amd64.exe'],
    ]
    for (const [platform, arch, expected] of cases) {
      test(`is ${expected} on ${platform}/${arch}`, () => {
        expect(assetName(platform, arch)).toBe(expected)
      })
    }

    test('is refused on a platform without a release', () => {
      expect(() => assetName('freebsd', 'x64')).toThrow(/BRUH_BINARY/)
    })
  })

  test('the release tag is bruh-vX.Y.Z for a version with or without its v, latest and a full tag stay', () => {
    expect([releaseTag('0.9.0'), releaseTag('v0.9.0'), releaseTag('bruh-v0.9.0'), releaseTag('latest')]).toEqual([
      'bruh-v0.9.0',
      'bruh-v0.9.0',
      'bruh-v0.9.0',
      'latest',
    ])
    expect(() => releaseTag('nightly')).toThrow(/BRUH_VERSION/)
  })

  test('the asset URL is the public download of build-bruh-releases', () => {
    expect(assetUrl('bruh-v0.9.0', 'SHA256SUMS')).toBe(
      'https://github.com/esistegalaber/build-bruh-releases/releases/download/bruh-v0.9.0/SHA256SUMS',
    )
  })

  test.describe('the latest bruh', () => {
    const release = (tag_name: string, extra: {draft?: boolean; prerelease?: boolean} = {}) => ({
      tag_name,
      draft: false,
      prerelease: false,
      ...extra,
    })

    test('is the highest by semver, not the first or the newest listed', () => {
      const releases = [release('bruh-v0.9.0'), release('bruh-v0.10.0'), release('bruh-v0.2.7')]

      expect(latestBruhTag(releases)).toBe('bruh-v0.10.0')
    })

    test('ignores other products, drafts and pre-releases', () => {
      const releases = [
        release('contract-v1.0.0'),
        release('bruh-v2.0.0', {draft: true}),
        release('bruh-v1.5.0', {prerelease: true}),
        release('bruh-v1.0.0-rc.1'),
        release('bruh-v0.9.0'),
      ]

      expect(latestBruhTag(releases)).toBe('bruh-v0.9.0')
    })

    test('fails naming build-bruh-releases when none is published', () => {
      expect(() => latestBruhTag([release('contract-v1.0.0')])).toThrow(/build-bruh-releases/)
    })
  })

  test('checksumOf reads the line of a file, with or without the binary marker', () => {
    const sums = `${hash}  bruh-linux-amd64\n${hashB} *bruh-darwin-arm64\n`

    expect([checksumOf(sums, 'bruh-linux-amd64'), checksumOf(sums, 'bruh-darwin-arm64')]).toEqual([hash, hashB])
    expect(() => checksumOf(sums, 'bruh-windows-amd64.exe')).toThrow(/lists no/)
  })

  test('verifyChecksum accepts a matching file and refuses a changed one', () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'bruh-')), 'bruh-linux-amd64')
    writeFileSync(file, 'binary')
    const sums = `${createHash('sha256').update('binary').digest('hex')}  bruh-linux-amd64\n`

    expect(() => verifyChecksum(file, sums)).not.toThrow()

    writeFileSync(file, 'changed')
    expect(() => verifyChecksum(file, sums)).toThrow(/checksum/)
  })
})
