import { build } from 'esbuild'

await build({
  entryPoints: ['extension/extension.ts'],
  bundle: true,
  outfile: 'dist-extension/extension.cjs',
  external: ['vscode'],
  platform: 'node',
  format: 'cjs',
  sourcemap: true,
})
