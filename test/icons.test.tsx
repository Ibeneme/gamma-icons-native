import { render } from '@testing-library/react-native';
import { createRef, Profiler } from 'react';
import { Svg } from 'react-native-svg';
import * as library from '../src';
import { Check, Home, IconProvider, Lock, type IconComponent, type IconProps, type IconVariant } from '../src';

type Json = { type: string; props: Record<string, unknown>; children: Json[] | null };

const icons = Object.entries(library).filter(([name]) => /^[A-Z]/.test(name) && name !== 'IconProvider') as [string, IconComponent][];
const VARIANTS: IconVariant[] = ['outline', 'solid', 'duotone', 'gradient'];
const two = { colors: ['#f00', '#00f'] };

let problems: unknown[][];
beforeEach(() => {
  problems = [];
  jest.spyOn(console, 'error').mockImplementation((...args) => void problems.push(args));
  jest.spyOn(console, 'warn').mockImplementation((...args) => void problems.push(args));
});
afterEach(() => {
  jest.restoreAllMocks();
  expect(problems).toEqual([]);
});

const flatten = (node: Json): Json[] => [node, ...(node.children ?? []).flatMap(flatten)];
const treeOf = async (element: React.ReactElement) => {
  const json = (await render(element)).toJSON() as unknown as Json | Json[];
  return (Array.isArray(json) ? json : [json]).flatMap(flatten);
};
const partsOf = async (props: IconProps = {}, Component = Home) => {
  const [svg, ...shapes] = await treeOf(<Component {...props} />);
  if (!svg) throw new Error('nothing rendered');
  return { svg: svg.props, shapes, all: JSON.stringify([svg, ...shapes]) };
};

describe('variants', () => {
  it('ships 16 named icons', () => {
    expect(icons).toHaveLength(16);
    for (const [name, Component] of icons) expect(Component.displayName).toBe(name);
  });

  it.each(icons)('%s renders cleanly in every variant', async (_, Component) => {
    for (const variant of VARIANTS) for (const applyTo of ['stroke', 'fill', 'both'] as const) {
      const { shapes, all } = await partsOf({ variant, gradient: { ...two, applyTo } }, Component);
      expect(shapes.length).toBeGreaterThan(0);
      expect(all).not.toMatch(/NaN|null,|undefined/);
      expect(all.includes('url(#')).toBe(variant === 'gradient');
      if (variant === 'duotone') expect(all).toMatch(/"(fill|stroke)Opacity":0.3/);
      if (variant === 'solid') expect(shapes.some((shape) => shape.props['fill'] === '#000000')).toBe(true);
      if (variant === 'outline') expect(shapes.some((shape) => 'fill' in shape.props)).toBe(false);
    }
  });

  it('applies duotone colours, and ignores an unusable opacity', async () => {
    const area = await partsOf({ variant: 'duotone', color: 'red', secondaryColor: 'blue', secondaryOpacity: 0.5 });
    expect(area.shapes[0]?.props).toMatchObject({ fill: 'blue', fillOpacity: 0.5 });
    expect((await partsOf({ variant: 'duotone', secondaryOpacity: NaN })).shapes[0]?.props).toMatchObject({ fillOpacity: 0.3 });
    expect((await partsOf({ variant: 'duotone', secondaryColor: 'blue' }, Check)).shapes[0]?.props).toMatchObject({ stroke: 'blue' });
  });

  it('paints the gradient where applyTo says', async () => {
    const stroke = await partsOf({ gradient: { ...two, angle: 90 } });
    expect(stroke.svg['stroke']).toMatch(/^url/);
    expect(stroke.shapes.find((shape) => shape.type === 'LinearGradient')?.props).toMatchObject({ x1: 0, y1: 12, x2: 24, y2: 12, gradientUnits: 'userSpaceOnUse' });
    const fill = await partsOf({ gradient: { ...two, applyTo: 'fill' } });
    expect(fill.svg['stroke']).toBe('#000000');
    expect(fill.all).toMatch(/"fill":"url/);
    const both = await partsOf({ gradient: { ...two, applyTo: 'both', type: 'radial' } });
    expect(both.svg['stroke']).toMatch(/^url/);
    expect(both.all).toMatch(/"fill":"url/);
    expect(both.shapes.some((shape) => shape.type === 'RadialGradient')).toBe(true);
  });

  it('lets an explicit variant beat the gradient prop', async () => {
    expect((await partsOf({ variant: 'outline', gradient: two })).all).not.toContain('Defs');
  });
});

describe('props', () => {
  it('has the documented defaults', async () => {
    expect((await partsOf()).svg).toMatchObject({ width: 24, height: 24, stroke: '#000000', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24' });
  });

  it('passes through Svg props, className and refs', async () => {
    const ref = createRef<Svg>();
    const onPress = jest.fn();
    const style = { opacity: 0.5 };
    const [svg] = await treeOf(<Home ref={ref} className="text-blue-500" testID="home" style={style} onPress={onPress} strokeLinecap="butt" strokeLinejoin="bevel" />);
    expect(svg?.props).toMatchObject({ className: 'text-blue-500', testID: 'home', style, onPress, strokeLinecap: 'butt', strokeLinejoin: 'bevel' });
    expect(ref.current).toBeInstanceOf(Svg);
  });

  it.each([[{ size: 48 }, 1], [{ size: 12 }, 4], [{ size: 48, strokeWidth: 3 }, 1.5], [{ size: 0 }, 2]])('absoluteStrokeWidth %j', async (props, expected) => {
    expect((await partsOf({ ...props, absoluteStrokeWidth: true })).svg['strokeWidth']).toBe(expected);
  });

  it.each([
    [{ size: 0 }, 0, 2], [{ size: -10 }, 24, 2], [{ size: NaN }, 24, 2], [{ size: Infinity }, 24, 2], [{ strokeWidth: 0 }, 24, 0], [{ strokeWidth: NaN }, 24, 2],
  ])('survives %j', async (props, size, strokeWidth) => {
    expect((await partsOf(props)).svg).toMatchObject({ width: size, height: size, strokeWidth });
  });

  it('does not pollute prototypes through spread props', async () => {
    await render(<Home {...JSON.parse('{"__proto__":{"polluted":"1"}}')} />);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('merges provider defaults under icon props', async () => {
    const tree = await treeOf(<IconProvider value={{ size: 32, strokeWidth: 1, variant: 'solid', color: 'red' }}><Home /><Home size={16} variant="outline" color="blue" /></IconProvider>);
    const [first, second] = tree.filter((node) => node.type === 'Svg');
    expect(first?.props).toMatchObject({ width: 32, stroke: 'red', strokeWidth: 1 });
    expect(first?.children?.[0]?.props['fill']).toBe('red');
    expect(second?.props).toMatchObject({ width: 16, stroke: 'blue' });
    expect(second?.children?.[0]?.props['fill']).toBeUndefined();
  });
});

describe('accessibility', () => {
  it('hides decorative icons and exposes labelled ones', async () => {
    const plain = (await partsOf()).svg;
    expect(plain).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no' });
    const labelled = (await partsOf({ accessibilityLabel: 'Home' })).svg;
    expect(labelled).toMatchObject({ accessible: true, accessibilityRole: 'image', accessibilityLabel: 'Home' });
    expect(labelled).not.toHaveProperty('accessibilityElementsHidden');
  });
});

describe('gradients', () => {
  it('gives every icon its own safe id, which survives a sibling unmounting', async () => {
    const screen = await render(<><Home key="a" gradient={two} /><Lock key="b" gradient={two} /></>);
    const ids = () => ([screen.toJSON()].flat() as unknown as Json[]).flatMap(flatten).filter((node) => node.type === 'LinearGradient').map((node) => node.props['id']);
    const [first, second] = ids();
    expect(first).not.toBe(second);
    for (const id of [first, second]) expect(id).toMatch(/^[\w-]+$/);
    await screen.rerender(<><Lock key="b" gradient={two} /></>);
    expect(ids()).toEqual([second]);
  });

  it('falls back when there are too few colours', async () => {
    for (const props of [{ gradient: { colors: [] } }, { variant: 'gradient' as const }]) {
      const { svg, all } = await partsOf(props);
      expect(svg['stroke']).toBe('#000000');
      expect(all).not.toContain('Defs');
    }
    const flat = await partsOf({ gradient: { colors: ['#f00'] } });
    expect(flat.svg['stroke']).toBe('#f00');
    expect(flat.all).not.toContain('Defs');
  });
});

describe('performance', () => {
  it('does not re-render icons when only the parent, or an inline provider value, changes', async () => {
    const onRender = jest.fn();
    const icon = <Profiler id="icon" onRender={onRender}><Home /></Profiler>;
    const screen = await render(<IconProvider value={{ size: 20 }}>{icon}</IconProvider>);
    await screen.rerender(<IconProvider value={{ size: 20 }}>{icon}</IconProvider>);
    expect(onRender).toHaveBeenCalledTimes(1);
  });

  it('renders 1,000 gradient icons quickly', async () => {
    const list = Array.from({ length: 1000 }, (_, index) => {
      const Component = (icons[index % icons.length] as [string, IconComponent])[1];
      return <Component key={index} gradient={two} />;
    });
    const start = performance.now();
    const screen = await render(<>{list}</>);
    const elapsed = performance.now() - start;
    const ids = ([screen.toJSON()].flat() as unknown as Json[]).flatMap(flatten).filter((node) => node.type === 'LinearGradient').map((node) => node.props['id']);
    expect(new Set(ids).size).toBe(1000);
    process.stdout.write(`1,000 gradient icons: ${elapsed.toFixed(0)} ms mounting in the test renderer\n`);
    // Generous on purpose: this catches a blow-up, not a slow CI machine.
    expect(elapsed).toBeLessThan(3000);
  });
});
