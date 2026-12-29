// Bundles a one-icon import and fails if it is too big or carries other icons along.
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const LIMIT = 2048;
const { name, peerDependencies } = JSON.parse(readFileSync('package.json', 'utf8'));

async function bundle(contents) {
  const result = await build({
    stdin: { contents, resolveDir: process.cwd() },
    alias: { [name]: './dist/index.mjs' },
    external: Object.keys(peerDependencies).flatMap((peer) => [peer, `${peer}/*`]),
    bundle: true, minify: true, format: 'esm', write: false, logLevel: 'warning',
  });
  const code = result.outputFiles[0].text;
  return { code, gzip: gzipSync(code).length };
}

const one = await bundle(`import { Home } from '${name}'; console.log(Home);`);
const all = await bundle(`import * as icons from '${name}'; console.log(icons);`);
const names = [...readFileSync('src/index.ts', 'utf8').matchAll(/export \{ (\w+) \} from '\.\/icons/g)].map((m) => m[1]);
const leaked = names.filter((icon) => icon !== 'Home' && new RegExp(`["'\`]${icon}["'\`]`).test(one.code));

console.log(`One icon: ${one.gzip} B gzipped (limit ${LIMIT}). All ${names.length}: ${all.gzip} B.`);
if (names.length < 2 || !/["'`]Home["'`]/.test(one.code)) throw new Error('Size check is not measuring what it should');
if (leaked.length) throw new Error(`Not tree-shaken: ${leaked.join(', ')}`);
if (one.gzip > LIMIT) throw new Error('Single icon import is over the size limit');
