// Packs the library, inspects the tarball, scans for secrets and unsafe code, then uses it as a consumer would.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const run = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const fail = (message) => { throw new Error(message); };

const EXPECTED = [
  'LICENSE', 'README.md', 'package.json',
  ...['js', 'mjs', 'd.ts', 'd.mts'].map((ext) => `dist/index.${ext}`),
].sort();

const LINKS = ['react', '@types/react', 'csstype', 'react-native'];

function consume(dir) {
  // Node cannot load React Native itself, so the runtime check uses a stand-in for react-native-svg.
  const svg = join(dir, 'node_modules/react-native-svg');
  mkdirSync(svg);
  const names = ['Svg', 'Path', 'Circle', 'Rect', 'Line', 'Polyline', 'Polygon', 'Defs', 'LinearGradient', 'RadialGradient', 'Stop'];
  writeFileSync(join(svg, 'index.js'), names.map((name) => `exports.${name} = '${name}';`).join('\n'));
  writeFileSync(join(dir, 'esm.mjs'), `import { Home } from '${pkg.name}'; if (Home.displayName !== 'Home') throw new Error('ESM');`);
  writeFileSync(join(dir, 'cjs.cjs'), `if (require('${pkg.name}').Home.displayName !== 'Home') throw new Error('CJS');`);
  run('node', ['esm.mjs'], dir);
  run('node', ['cjs.cjs'], dir);
  rmSync(svg, { recursive: true });
  symlinkSync(resolve('node_modules/react-native-svg'), svg);

  const usage = `
    import { createRef } from 'react';
    import type { Svg } from 'react-native-svg';
    import { Home, IconProvider, createIcon, type IconProps } from '${pkg.name}';
    const props: IconProps = { size: 32, className: 'text-blue-500', testID: 'x', onPress: () => undefined, style: { margin: 4 } };
    export const ok = <IconProvider value={{ size: 20 }}><Home {...props} ref={createRef<Svg>()} gradient={{ colors: ['red'] }} /></IconProvider>;
    // @ts-expect-error unknown variant
    export const bad = <Home variant="nope" />;
    // @ts-expect-error sizes are numbers on native
    export const worse = <Home size="2rem" />;
    export const Custom = createIcon('Custom', { outline: [['path', { d: 'M0 0' }]], solid: [] });`;
  writeFileSync(join(dir, 'use.tsx'), usage);
  for (const [module, moduleResolution] of [['esnext', 'bundler'], ['node16', 'node16']]) {
    run('node', [resolve('node_modules/typescript/bin/tsc'), '--noEmit', '--strict', '--skipLibCheck', '--jsx', 'react-jsx', '--target', 'es2022', '--module', module, '--moduleResolution', moduleResolution, 'use.tsx'], dir);
  }
}

const FORBIDDEN = [/dangerouslySetInnerHTML/, /\beval\s*\(/, /new Function\b/, /__proto__/, /javascript:/i, /<script/i, /innerHTML/];
const SECRETS = [
  /npm_[A-Za-z0-9]{36}/, /gh[pousr]_[A-Za-z0-9]{36}/, /github_pat_\w{50}/, /AKIA[0-9A-Z]{16}/, /sk-[\w-]{32}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY/, /_authToken\s*=/,
];

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git'].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path;
  }
}

for (const file of files('.')) {
  if (/(^|\/)(\.env(\..*)?|\.npmrc|.*\.pem)$/.test(file)) fail(`Secret-bearing file in the repo: ${file}`);
  const text = readFileSync(file, 'utf8');
  if (SECRETS.some((pattern) => pattern.test(text))) fail(`Possible secret in ${file}`);
}
if (Object.keys(pkg.dependencies ?? {}).length) fail('Runtime dependencies are not allowed');

const work = mkdtempSync(join(tmpdir(), 'icons-'));
try {
  const [packed] = JSON.parse(run('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', work]));
  const contents = packed.files.map((file) => file.path).sort();
  if (contents.join() !== EXPECTED.join()) fail(`Unexpected tarball contents:\n${contents.join('\n')}`);

  const installed = join(work, 'node_modules', pkg.name);
  mkdirSync(installed, { recursive: true });
  run('tar', ['-xzf', join(work, packed.filename), '-C', installed, '--strip-components', '1']);
  for (const file of files(join(installed, 'dist'))) {
    const hit = FORBIDDEN.find((pattern) => pattern.test(readFileSync(file, 'utf8')) && !file.includes('.d.'));
    if (hit) fail(`${file} contains ${hit}`);
  }

  // The repo's own copies stand in for the peers, which keeps this offline and fast.
  for (const dependency of LINKS) {
    const target = join(work, 'node_modules', dependency);
    mkdirSync(resolve(target, '..'), { recursive: true });
    if (!existsSync(target)) symlinkSync(resolve('node_modules', dependency), target);
  }
  consume(work);
  console.log(`Tarball OK: ${contents.length} files, ${packed.size} B. Consumer checks passed.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
