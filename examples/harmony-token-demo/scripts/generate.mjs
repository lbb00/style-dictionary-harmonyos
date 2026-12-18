import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { formatTheme } from '../style-dictionary.config.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const files = []
for (const theme of ['base', 'dark']) {
  files.push(...await formatTheme(theme))
}
for (const file of files) {
  const destination = resolve(root, file.path)
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, file.output)
  process.stdout.write(`生成 ${file.path}\n`)
}
