import { readFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { getBabelOutputPlugin } from '@rollup/plugin-babel'
import vue from 'rollup-plugin-vue'
import postcss from 'rollup-plugin-postcss'
import autoprefixer from 'autoprefixer'
import terser from '@rollup/plugin-terser'
import peerDepsExternal from 'rollup-plugin-peer-deps-external'

import pkg from './package.json'

const name = 'AvatarCropper'
const outFilename = (infix) => `./dist/avatar-cropper.${infix}.js`

const production =
  process.env.NODE_ENV === 'production' && !process.env.ROLLUP_WATCH

// Process the Cropper stylesheet with PostCSS instead of emitting a CSS
// import/require in the JavaScript entry points (Node cannot load CSS).
// Production bundles need synchronous MIME lookup even on Node versions
// without require(ESM). Resolve the already-installed lite entry and let
// Rollup include its relative imports. Keep development globals unchanged.
const external = Object.keys(pkg.dependencies || {})
  .filter((id) => !production || id !== 'mime')
  .concat(production ? ['vue'] : ['vue', 'mime/lite'])

const mimeEntry = production ? require.resolve('mime/lite') : null
const mimeLicense = production
  ? '/*! @license mime (MIT)\n' +
    readFileSync(resolve(dirname(mimeEntry), '../../LICENSE'), 'utf8').trim() +
    '\n*/'
  : ''

const globals = {
  cropperjs: 'Cropper',
  vue: 'Vue',
  'mime/lite': 'mime',
}

const output = []
const plugins = [
  {
    name: 'resolve-cropper-stylesheet',
    resolveId(id) {
      // PostCSS transforms CSS but does not resolve bare module specifiers.
      if (id === 'cropperjs/dist/cropper.css') return require.resolve(id)
      if (production && id === 'mime/lite') return mimeEntry
      return null
    },
  },
  vue({
    preprocessStyles: false,
    template: {
      isProduction: production,
      compilerOptions: {
        whitespace: 'condense',
      },
    },
  }),
  postcss({
    plugins: [autoprefixer],
  }),
  peerDepsExternal(),
]

if (production) {
  output.push(
    {
      file: outFilename('esm'),
      format: 'esm',
      name,
      banner: mimeLicense,
      plugins: [
        getBabelOutputPlugin({
          // Preserve ESM and inline helpers without a runtime dependency.
          presets: [['@babel/env', { modules: false }]],
        }),
        terser({ output: { ecma: 6, comments: /@license/ } }),
      ],
      globals,
    },
    {
      file: outFilename('umd'),
      format: 'umd',
      name,
      exports: 'default',
      banner: mimeLicense,
      plugins: [
        // Preserve Rollup's UMD wrapper and explicit browser globals.
        // Inline Babel helpers instead of introducing runtime require() calls.
        getBabelOutputPlugin({
          allowAllFormats: true,
          presets: [['@babel/env', { modules: false }]],
        }),
        terser({ output: { ecma: 5, comments: /@license/ } }),
      ],
      globals,
    },
  )
} else {
  output.push({
    file: './dev/avatar-cropper.js',
    format: 'umd',
    name,
    globals,
  })
}

export default {
  input: './src/index.js',
  external,
  output,
  plugins,
}
