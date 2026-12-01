import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

async function assetFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await assetFiles(path))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

function offlineShell(): Plugin {
  const template = join(dirname(fileURLToPath(import.meta.url)), 'scripts/offline-worker.js')
  return {
    name: 'offline-shell',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir) return
      const output = resolve(dir)
      const workerPath = join(output, 'sw.js')
      const worker = await readFile(template, 'utf8')
      const hash = createHash('sha256').update(worker)
      const paths: string[] = []
      for (const file of (await assetFiles(output)).sort()) {
        if (file === workerPath || file.endsWith('.map')) continue
        const path = relative(output, file).split(sep).map(encodeURIComponent).join('/')
        paths.push(path)
        hash.update(path).update('\0').update(await readFile(file)).update('\0')
      }
      const source = worker
        .replace('__BUILD_VERSION__', JSON.stringify(hash.digest('hex').slice(0, 20)))
        .replace('__BUILD_ASSETS__', JSON.stringify(paths))
      await writeFile(workerPath, source)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [offlineShell()],
})
