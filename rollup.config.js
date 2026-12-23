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
const external = Object.keys(pkg.dependencies || {}).concat([
  'vue',
  'mime/lite',
])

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
      plugins: [
        getBabelOutputPlugin({
          // Preserve ESM and inline helpers without a runtime dependency.
          presets: [['@babel/env', { modules: false }]],
        }),
        terser({ output: { ecma: 6 } }),
      ],
      globals,
    },
    {
      file: outFilename('umd'),
      format: 'umd',
      name,
      exports: 'default',
      // mime v4 is ESM; require() returns its module namespace in modern Node.
      // Also preserve the plain mime object provided by browser globals.
      interop: (id) => id === 'mime/lite' ? 'auto' : 'default',
      plugins: [
        // Preserve Rollup's UMD wrapper and explicit browser globals.
        // Inline Babel helpers instead of introducing runtime require() calls.
        getBabelOutputPlugin({
          allowAllFormats: true,
          presets: [['@babel/env', { modules: false }]],
        }),
        terser({ output: { ecma: 5 } }),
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
