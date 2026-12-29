export type IconVariant = 'outline' | 'solid' | 'duotone' | 'gradient';

export interface IconGradient {
  /** Default `linear`. */
  type?: 'linear' | 'radial';
  /** Evenly spaced stops. One colour paints flat; none falls back to `color`. */
  colors: readonly string[];
  /** Degrees, as in CSS: 0 points up, 90 points right. Default 135. Linear only. */
  angle?: number;
  /** Default `stroke`. */
  applyTo?: 'stroke' | 'fill' | 'both';
}

export type IconTag = 'path' | 'circle' | 'rect' | 'line' | 'polyline' | 'polygon';

/** `fill`: a closed area that can be filled. `stroke`: a line duotone draws in the secondary colour. */
export type IconElement = readonly [tag: IconTag, attributes: Readonly<Record<string, string>>, tone?: 'fill' | 'stroke'];

export interface IconNode {
  outline: readonly IconElement[];
  solid: readonly IconElement[];
  /** Only needed when the outline has no area to tint. */
  duotone?: readonly IconElement[];
}

export interface IconDefaults<Length = number | string> {
  size?: Length | undefined;
  strokeWidth?: Length | undefined;
  variant?: IconVariant | undefined;
  color?: string | undefined;
}

export interface IconStyle<Length = number | string> extends IconDefaults<Length> {
  /** Keep the stroke the same thickness on screen at every `size`. */
  absoluteStrokeWidth?: boolean | undefined;
  /** Second duotone colour. Default: `color`. */
  secondaryColor?: string | undefined;
  /** Second duotone opacity, 0 to 1. Default 0.3. */
  secondaryOpacity?: number | undefined;
  /** Implies `variant="gradient"` unless `variant` is set on the same icon. */
  gradient?: IconGradient | undefined;
}

const LENGTH = /^\+?(\d+(\.\d*)?|\.\d+)([a-z]+|%)?$/i;

function firstLength(...values: unknown[]): number | string | undefined {
  return values.find((value): value is number | string =>
    typeof value === 'number' ? value >= 0 && value < Infinity : typeof value === 'string' && LENGTH.test(value.trim()),
  );
}

/** Pixels for numbers, "24" and "24px"; undefined for units that depend on the page. */
function toPixels(value: number | string): number | undefined {
  return typeof value === 'number' || /^[+\d.\s]+(px)?\s*$/i.test(value) ? parseFloat(String(value)) : undefined;
}

const round = (value: number) => Math.round(value * 1000) / 1000 + 0;

/** Gradient line for a CSS angle, in the 24x24 viewBox. */
export function angleToCoords(angle?: number) {
  const radians = ((Number.isFinite(angle) ? (angle as number) : 135) * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const half = 12 * (Math.abs(sin) + Math.abs(cos));
  return {
    x1: round(12 - sin * half),
    y1: round(12 + cos * half),
    x2: round(12 + sin * half),
    y2: round(12 - cos * half),
  };
}

export function resolveGradient(gradient?: IconGradient) {
  const colors = Array.isArray(gradient?.colors)
    ? (gradient.colors as unknown[]).filter((color): color is string => typeof color === 'string' && color.trim() !== '')
    : [];
  if (!gradient || !colors.length) return undefined;
  return {
    applyTo: gradient.applyTo ?? 'stroke',
    flat: colors.length === 1 ? colors[0] : undefined,
    radial: gradient.type === 'radial',
    coords: angleToCoords(gradient.angle),
    stops: colors.map((color, index) => ({ color, offset: round(index / Math.max(1, colors.length - 1)) })),
  };
}

/** Every styling decision, as plain data both renderers can draw. */
export function resolveStyle(
  node: IconNode,
  props: IconStyle,
  defaults: IconDefaults,
  gradient: ReturnType<typeof resolveGradient>,
  gradientId: string,
  fallbackColor: string,
) {
  const color = props.color || defaults.color || fallbackColor;
  const size = firstLength(props.size, defaults.size) ?? 24;
  const variant = props.variant ?? (props.gradient ? 'gradient' : defaults.variant);

  let strokeWidth = firstLength(props.strokeWidth, defaults.strokeWidth) ?? 2;
  let fixedStroke = false;
  if (props.absoluteStrokeWidth) {
    const pixels = toPixels(size);
    // Relative sizes cannot be computed here, so the browser is asked to hold the stroke instead.
    if (pixels === undefined) fixedStroke = true;
    else if (pixels > 0) strokeWidth = round((parseFloat(String(strokeWidth)) * 24) / pixels);
  }

  let elements = node.outline;
  let stroke = color;
  let fillTone: { fill: string; fillOpacity?: number } | undefined;
  let strokeTone: { stroke: string; strokeOpacity: number } | undefined;
  let usesGradient = false;

  if (variant === 'solid') {
    elements = node.solid;
    fillTone = { fill: color };
  } else if (variant === 'duotone') {
    elements = node.duotone ?? node.outline;
    const secondary = props.secondaryColor || color;
    const given = props.secondaryOpacity;
    const opacity = typeof given === 'number' && given >= 0 && given <= 1 ? given : 0.3;
    fillTone = { fill: secondary, fillOpacity: opacity };
    strokeTone = { stroke: secondary, strokeOpacity: opacity };
  } else if (variant === 'gradient' && gradient) {
    const paint = gradient.flat ?? `url(#${gradientId})`;
    usesGradient = !gradient.flat;
    if (gradient.applyTo === 'stroke') stroke = paint;
    else {
      fillTone = { fill: paint };
      // Icons made only of lines have nothing to fill, so `fill` uses their solid shape like `both`.
      if (gradient.applyTo === 'both' || !node.outline.some((element) => element[2] === 'fill')) {
        elements = node.solid;
        stroke = paint;
      }
    }
  }
  return { size, strokeWidth, fixedStroke, stroke, elements, fillTone, strokeTone, usesGradient };
}
