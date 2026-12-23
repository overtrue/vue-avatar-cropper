// Exercise the package exports using Node's real module loaders.
// No build-time aliases, mocks, or extra runtime dependencies.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const commonjs = require('vue-avatar-cropper')
const { default: esm } = await import('vue-avatar-cropper')

for (const [name, plugin] of [['CommonJS', commonjs], ['ESM', esm]]) {
  assert.equal(typeof plugin.install, 'function', name + ' plugin export')
  let registered
  plugin.install({
    component(name, component) {
      registered = { name, component }
    },
  })
  assert.equal(registered.name, 'avatar-cropper')
  assert.equal(registered.component, plugin)
  assert.equal(
    plugin.methods.getFilename.call({ fileName: 'avatar.original.png' }, { type: 'image/png' }),
    'avatar.original.png',
    name + ' MIME interoperability',
  )
  console.log(name + ' package export, registration and MIME interoperability passed')
}
