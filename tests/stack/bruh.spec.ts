import {expect, test} from '../../support/fixtures'

test.describe('bruh against the stack', () => {
  // TC2: the API refuses a token it doesn't know with 401, and bruh reports its message (exit code 1: refused)
  test('bruh build search with the token bruh_invalid exits 1 and stderr carries the API refusal', async ({bruh}) => {
    const result = await bruh(['build', 'search'], {token: 'bruh_invalid'})

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain('Unknown or revoked token')
  })
})
