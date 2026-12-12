import {mkdtempSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {assetName, checksumOf, releaseTag, verifyChecksum} from '../../support/bruh'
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

  test('the release tag gets its v, latest and tags with one stay', () => {
    expect([releaseTag('0.1.0'), releaseTag('v0.1.0'), releaseTag('latest')]).toEqual(['v0.1.0', 'v0.1.0', 'latest'])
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
