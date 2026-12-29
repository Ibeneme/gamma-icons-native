import { afterEach, beforeEach, describe, it } from 'node:test';
import { expect } from 'expect';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generate, parseSvg } from '../scripts/generate.mjs';

const svg = (body: string, attributes = 'viewBox="0 0 24 24"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;
const quiet = () => undefined;

describe('parseSvg', () => {
  it('keeps geometry and tones, and drops presentation', () => {
    expect(parseSvg(svg('<g><circle data-tone="fill" cx="12" cy="12" r="4" stroke-width="3"/></g><path fill="currentColor" d="M1 1h4v4z"/>'))).toEqual([
      ['circle', { cx: '12', cy: '12', r: '4' }, 'fill'],
      ['path', { d: 'M1 1h4v4z' }, 'fill'],
    ]);
  });

  it('strips everything hostile and says so', () => {
    const removed: string[] = [];
    const nodes = parseSvg(
      svg(`<script>alert(1)</script><style>@import url(//evil)</style><foreignObject><body onload="x()"/></foreignObject>
        <image href="https://evil/x.png"/><use href="https://evil#a"/><a href="javascript:alert(1)"><path d="M9 9h1"/></a>
        <animate attributeName="href" values="javascript:alert(1)"/>
        <path d="M1 1h4" onclick="alert(1)" style="background:url(//evil)" href="javascript:alert(1)"/>`, 'viewBox="0 0 24 24" onload="alert(1)"'),
      'bad.svg', (message: string) => removed.push(message),
    );
    expect(nodes).toEqual([['path', { d: 'M1 1h4' }]]);
    expect(removed.join()).toMatch(/<script>.*<foreignObject>.*onclick/s);
  });

  for (const [name, source] of [
    ['malformed XML', '<svg viewBox="0 0 24 24"><path d="M1 1"'],
    ['not an SVG', '<html/>'],
    ['empty input', ''],
    ['no shapes', svg('')],
    ['only hostile content', svg('<script>1</script>')],
    ['wrong viewBox', svg('<path d="M1 1h4"/>', 'viewBox="0 0 32 32"')],
    ['transform', svg('<g transform="scale(2)"><path d="M1 1h4"/></g>')],
    ['entities', `<!DOCTYPE svg [<!ENTITY a "b">]>${svg('<path d="M1 1h4"/>')}`],
    ['script URI in geometry', svg('<circle cx="javascript:alert(1)" cy="1" r="1"/>')],
    ['evenodd holes', svg('<path fill-rule="evenodd" d="M1 1h4v4z"/>')],
    ['unknown tone', svg('<path data-tone="x" d="M1 1h4"/>')],
  ] as const) {
    it(`rejects ${name}`, () => expect(() => parseSvg(source, 'bad.svg', quiet)).toThrow());
  }
});

describe('generate', () => {
  let root: string;
  const icon = (variant: string, name: string, source = svg('<path d="M1 1h4"/>')) => {
    mkdirSync(join(root, 'icons', variant), { recursive: true });
    writeFileSync(join(root, 'icons', variant, `${name}.svg`), source);
  };
  beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'generate-')); });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('writes components and the index, and removes stale ones', () => {
    icon('outline', 'arrow-up'); icon('solid', 'arrow-up');
    mkdirSync(join(root, 'src/icons'), { recursive: true });
    writeFileSync(join(root, 'src/icons/old.ts'), '');
    expect(generate(root)).toEqual(['ArrowUp']);
    expect(readFileSync(join(root, 'src/index.ts'), 'utf8')).toContain("export { ArrowUp } from './icons/arrow-up';");
    expect(existsSync(join(root, 'src/icons/old.ts'))).toBe(false);
  });

  it('leaves existing output alone when an icon is bad', () => {
    icon('outline', 'one'); icon('solid', 'one', '<svg');
    mkdirSync(join(root, 'src/icons'), { recursive: true });
    writeFileSync(join(root, 'src/icons/one.ts'), 'old');
    expect(() => generate(root)).toThrow();
    expect(readFileSync(join(root, 'src/icons/one.ts'), 'utf8')).toBe('old');
  });

  it('needs both versions and a safe file name', () => {
    icon('outline', 'one');
    expect(() => generate(root)).toThrow(/outline and a solid/);
    rmSync(join(root, 'icons'), { recursive: true });
    icon('outline', "x'); evil('"); icon('solid', "x'); evil('");
    expect(() => generate(root)).toThrow(/kebab-case/);
  });
});
