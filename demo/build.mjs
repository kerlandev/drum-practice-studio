import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'
await mkdir('dist', { recursive: true })
await build({
  entryPoints: { app: 'src/app.tsx', processor: 'src/audio/processor.ts' },
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  outdir: 'dist',
  loader: { '.woff2': 'file' },
  assetNames: '[name]',
  define: { 'process.env.NODE_ENV': '"production"' },
})
await copyFile('public/index.html', 'dist/index.html')
await copyFile('node_modules/@fontsource-variable/inter/LICENSE', 'dist/Inter-LICENSE.txt')
for (const pkg of ['lucide-react', 'react', 'react-dom', 'scheduler']) {
  await copyFile('node_modules/' + pkg + '/LICENSE', 'dist/' + pkg + '-LICENSE.txt')
}
