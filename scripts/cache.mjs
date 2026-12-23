import { readFile, writeFile, readdir } from 'node:fs/promises'
import { relative, join } from 'node:path'
import { createHash } from 'node:crypto'
const dir = 'dist/'
const paths = (await readdir(dir, { recursive: true, withFileTypes: true }))
  .filter((x) => x.isFile() && x.name !== 'sw.js')
  .map((x) => relative(dir, join(x.parentPath, x.name)).replaceAll('\\', '/'))
  .sort()
const source = await readFile('scripts/worker.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const file of paths) hash.update(file).update(await readFile(dir + file))
const version = 'inkblade-' + hash.digest('hex').slice(0, 14)
await writeFile(
  dir + 'sw.js',
  'const VERSION=' + JSON.stringify(version) + ', ASSETS=' + JSON.stringify(paths) + '\n' + source,
)
console.log('Precached', paths.length, 'files in', version)
