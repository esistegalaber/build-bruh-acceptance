// The released `bruh`: resolved once in globalSetup (support/stack.ts), run by the `bruh` fixture.
import {execFileSync, spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {env} from './env'

/** Where the public releases of `bruh` live: build-bruh-cli publishes it itself (tags `vX.Y.Z`). */
const RELEASES_REPOSITORY = 'esistegalaber/build-bruh-cli'

/** A release tag: `vX.Y.Z`. */
const VERSION_TAG = /^v\d+\.\d+\.\d+$/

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

/** `v0.9.0` for `0.9.0` and `v0.9.0`; `latest` stays as it is; anything else is refused. */
export function releaseTag(version: string): string {
  if (version === 'latest') {
    return version
  }
  const tag = /^\d/.test(version) ? `v${version}` : version
  if (!VERSION_TAG.test(tag)) {
    throw new Error(`BRUH_VERSION ${version} is neither latest nor a version such as v0.9.0`)
  }
  return tag
}

/** The URL `latest` is resolved through: the latest release of build-bruh-cli (GitHub skips drafts and pre-releases). */
export function latestReleaseUrl(): string {
  return `https://api.github.com/repos/${RELEASES_REPOSITORY}/releases/latest`
}

/** The public download URL of a release asset. */
export function assetUrl(tag: string, file: string): string {
  return `https://github.com/${RELEASES_REPOSITORY}/releases/download/${tag}/${file}`
}

async function get(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`)
  }
  return response
}

/** Resolves `latest` to the tag of build-bruh-cli's latest release: one anonymous call of the releases API. */
async function latestPublishedTag(): Promise<string> {
  const response = await get(latestReleaseUrl(), {headers: {Accept: 'application/vnd.github+json'}})
  const {tag_name: tag} = (await response.json()) as {tag_name?: string}
  if (!tag || !VERSION_TAG.test(tag)) {
    throw new Error(`${latestReleaseUrl()} names no release vX.Y.Z (tag_name ${tag}): set BRUH_BINARY to a bruh you built`)
  }
  return tag
}

/**
 * The `bruh` the suite uses: `BRUH_BINARY`, else the public release `BRUH_VERSION` (default `latest`, the latest release
 * of build-bruh-cli) downloaded anonymously into `.bruh/<tag>/` and checked against `SHA256SUMS`.
 */
export async function resolveBruh(root: string): Promise<string> {
  if (env.bruhBinaryOverride) {
    const binary = path.resolve(env.bruhBinaryOverride)
    if (!existsSync(binary)) {
      throw new Error(`BRUH_BINARY ${binary} does not exist`)
    }
    return binary
  }
  const requested = releaseTag(env.bruhVersion)
  const tag = requested === 'latest' ? await latestPublishedTag() : requested
  const dir = path.join(root, '.bruh', tag)
  const asset = assetName()
  const binary = path.join(dir, asset)
  const [download, sums] = await Promise.all([
    get(assetUrl(tag, asset)).then(async response => Buffer.from(await response.arrayBuffer())),
    get(assetUrl(tag, 'SHA256SUMS')).then(response => response.text()),
  ])
  mkdirSync(dir, {recursive: true})
  writeFileSync(binary, download)
  verifyChecksum(binary, sums)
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
