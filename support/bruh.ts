// The released `bruh`: resolved once in globalSetup (support/stack.ts), run by the `bruh` fixture.
import {execFileSync, spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {chmodSync, existsSync, mkdirSync, readFileSync} from 'node:fs'
import path from 'node:path'
import {env} from './env'

/** Where the release of `bruh` lives; the repo is private, so `gh` must be signed in (or have `GH_TOKEN`). */
export const BRUH_REPOSITORY = 'esistegalaber/build-bruh-cli'

/** What a `bruh` run printed. */
export type BruhResult = {exitCode: number; stdout: string; stderr: string}

/** The name of the release asset for a platform: `bruh-<os>-<arch>`, with `.exe` on Windows. */
export function assetName(platform: string = process.platform, arch: string = process.arch): string {
  const os = {darwin: 'darwin', linux: 'linux', win32: 'windows'}[platform]
  const cpu = {x64: 'amd64', arm64: 'arm64'}[arch]
  if (!os || !cpu) {
    throw new Error(`No bruh release for ${platform}/${arch}: set BRUH_BINARY to a bruh you built`)
  }
  return `bruh-${os}-${cpu}${os === 'windows' ? '.exe' : ''}`
}

/** The checksum `SHA256SUMS` (`sha256sum` format) lists for a file. */
export function checksumOf(sums: string, file: string): string {
  for (const line of sums.split('\n')) {
    const match = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line)
    if (match && match[2] === file) {
      return match[1].toLowerCase()
    }
  }
  throw new Error(`SHA256SUMS lists no ${file}`)
}

/** Throws unless the file's SHA-256 is the one `SHA256SUMS` lists for it. */
export function verifyChecksum(binary: string, sums: string): void {
  const expected = checksumOf(sums, path.basename(binary))
  const actual = createHash('sha256').update(readFileSync(binary)).digest('hex')
  if (actual !== expected) {
    throw new Error(`The checksum of ${binary} is ${actual}, SHA256SUMS lists ${expected}`)
  }
}

/** `v0.1.0` for `0.1.0`; `latest` and tags with a `v` stay as they are. */
export function releaseTag(version: string): string {
  return /^\d/.test(version) ? `v${version}` : version
}

/**
 * The `bruh` the suite uses: `BRUH_BINARY`, else the release `BRUH_VERSION` (default `latest`) downloaded with `gh`
 * into `.bruh/<version>/` and checked against `SHA256SUMS`.
 */
export function resolveBruh(root: string): string {
  if (env.bruhBinaryOverride) {
    const binary = path.resolve(env.bruhBinaryOverride)
    if (!existsSync(binary)) {
      throw new Error(`BRUH_BINARY ${binary} does not exist`)
    }
    return binary
  }
  const tag = releaseTag(env.bruhVersion)
  const dir = path.join(root, '.bruh', tag)
  const asset = assetName()
  mkdirSync(dir, {recursive: true})
  execFileSync(
    'gh',
    ['release', 'download', ...(tag === 'latest' ? [] : [tag]), '-R', BRUH_REPOSITORY, '-p', asset, '-p', 'SHA256SUMS', '--dir', dir, '--clobber'],
    {stdio: ['ignore', 'inherit', 'inherit']},
  )
  const binary = path.join(dir, asset)
  verifyChecksum(binary, readFileSync(path.join(dir, 'SHA256SUMS'), 'utf8'))
  chmodSync(binary, 0o755)
  return binary
}

/** What `bruh --version` prints. */
export function versionOf(binary: string): string {
  return execFileSync(binary, ['--version'], {encoding: 'utf8'}).trim()
}

/** Runs `bruh` against the API with the Team token `token`; a non-zero exit is a result, not an error. */
export function runBruh(binary: string, args: string[], options: {url: string; token: string}): Promise<BruhResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      env: {...process.env, BRUH_URL: options.url, BRUH_TOKEN: options.token},
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('error', reject)
    child.on('close', code => resolve({exitCode: code ?? -1, stdout, stderr}))
  })
}
