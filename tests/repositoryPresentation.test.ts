import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('package and lockfile declare the same version and Node 22 baseline', () => {
  const pkg = JSON.parse(read('package.json'))
  const lock = JSON.parse(read('package-lock.json'))
  assert.equal(pkg.engines.node, '>=22.13.0 <23')
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].version, pkg.version)
  assert.deepEqual(lock.packages[''].engines, pkg.engines)
})

test('README separates setup from production and states customer auth requirements', () => {
  const readme = read('README.md')
  const setup = readme.slice(readme.indexOf('## Local Setup'), readme.indexOf('## Configure Models'))
  const passwordPosition = setup.indexOf('ADMIN_PASSWORD')
    const startPosition = setup.indexOf('npm run dev:full')
    assert.ok(passwordPosition >= 0)
    assert.ok(startPosition >= 0)
    assert.ok(passwordPosition < startPosition)
  assert.match(setup, /npm ci/)
  assert.doesNotMatch(setup, /npm install/)
  assert.match(readme, /Google OAuth.*customer registration\/login/)
  assert.match(readme, /gmail\.com/)
  assert.match(readme, /Workspace\/custom-domain/)
  assert.match(readme, /Self-hosted means you run the gateway, not the AI models/)
  assert.match(readme, /Customer entitlements and upstream resources are separate/)
  assert.match(readme, /docs\/DEPLOYMENT\.md/)
})

test('production guide preserves API paths, isolates ingress, and uses online backups', () => {
  const guide = read('docs/DEPLOYMENT.md')
  assert.match(guide, /HOST=127\.0\.0\.1/)
  assert.match(guide, /NODE_ENV=production/)
  assert.match(guide, /ADMIN_ALLOWED_HOSTS=admin\.example\.com/)
  assert.match(guide, /@backend path \/api \/api\/\* \/v1 \/v1\/\* \/i \/i\/\*/)
  assert.match(guide, /header_up -CF-Connecting-IP/)
  assert.match(guide, /flush_interval -1/)
  assert.match(guide, /\.backup/)
  assert.match(guide, /Restore only with the application stopped/)
  assert.match(guide, /source-reviewed deployment recipe/)
})

test('repository card is a 1280 by 640 PNG', () => {
  const image = readFileSync(new URL('../public/brand/social-preview-tokenation.png', import.meta.url))
  assert.deepEqual(image.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  assert.equal(image.toString('ascii', 12, 16), 'IHDR')
  assert.equal(image.readUInt32BE(16), 1280)
  assert.equal(image.readUInt32BE(20), 640)
})

test('support and issue policies direct vulnerability reports to private channels', () => {
  const security = read('SECURITY.md')
  assert.match(security, /private vulnerability reporting/)
  assert.match(security, /security@tokenation\.biz\.id/)
  for (const path of ['SUPPORT.md', '.github/ISSUE_TEMPLATE/bug_report.yml', '.github/ISSUE_TEMPLATE/feature_request.yml']) {
    const text = read(path)
    assert.match(text, /SECURITY\.md/)
    assert.match(text, /synthetic/i)
    assert.match(text, /session cookies/)
    assert.match(text, /database dumps/)
  }
})
