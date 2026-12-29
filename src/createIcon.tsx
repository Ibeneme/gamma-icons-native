import {
  createContext, createElement, forwardRef, memo, useContext, useId, useMemo,
  type ComponentType, type ForwardRefExoticComponent, type ReactNode, type RefAttributes,
} from 'react';
import {
  Circle, Defs, Line, LinearGradient, Path, Polygon, Polyline, RadialGradient, Rect, Stop, Svg, type SvgProps,
} from 'react-native-svg';
import { resolveGradient, resolveStyle, type IconDefaults as Defaults, type IconNode, type IconStyle, type IconTag } from './core';

export type { IconElement, IconGradient, IconNode, IconTag, IconVariant } from './core';
export type IconDefaults = Defaults<number>;

export interface IconProps extends IconStyle<number>, Omit<SvgProps, keyof IconStyle> {
  /** Passed to `Svg` for Tailwind-style libraries. */
  className?: string;
}

export type IconComponent = ForwardRefExoticComponent<IconProps & RefAttributes<Svg>>;

const TAGS = {
  path: Path, circle: Circle, rect: Rect, line: Line, polyline: Polyline, polygon: Polygon,
} as unknown as Record<IconTag, ComponentType<Record<string, unknown>>>;

const NO_DEFAULTS: IconDefaults = {};
const IconContext = createContext(NO_DEFAULTS);

/** Defaults for every icon below it. Props on an icon win. */
export function IconProvider({ value, children }: { value: IconDefaults; children?: ReactNode }) {
  const { size, strokeWidth, variant, color } = value;
  // Keyed on the values so an inline `value={{ ... }}` does not re-render every icon.
  const stable = useMemo(() => ({ size, strokeWidth, variant, color }), [size, strokeWidth, variant, color]);
  return <IconContext.Provider value={stable}>{children}</IconContext.Provider>;
}

export function createIcon(name: string, node: IconNode): IconComponent {
  const Component = memo(
    forwardRef<Svg, IconProps>(function Icon(props, ref) {
      const {
        size, color, variant, strokeWidth, absoluteStrokeWidth, secondaryColor, secondaryOpacity, gradient,
        strokeLinecap = 'round', strokeLinejoin = 'round', children, ...rest
      } = props;
      const defaults = useContext(IconContext);
      const id = `gi-${useId().replace(/[^\w-]/g, '')}`;
      const resolved = useMemo(() => resolveGradient(gradient), [gradient]);
      const style = resolveStyle(node, props, defaults, resolved, id, '#000000');
      const labelled = rest.accessibilityLabel || rest['aria-label'];

      return (
        <Svg
          viewBox="0 0 24 24"
          width={style.size}
          height={style.size}
          fill="none"
          stroke={style.stroke}
          strokeWidth={style.strokeWidth}
          strokeLinecap={strokeLinecap}
          strokeLinejoin={strokeLinejoin}
          {...(labelled
            ? { accessible: true, accessibilityRole: 'image' as const }
            : { accessibilityElementsHidden: true, importantForAccessibility: 'no' as const })}
          {...rest}
          ref={ref}
        >
          {style.usesGradient && resolved ? (
            <Defs>
              {createElement(
                (resolved.radial ? RadialGradient : LinearGradient) as ComponentType<Record<string, unknown>>,
                // User space, not bounding box: a straight line has an empty box and would not be painted.
                { id, gradientUnits: 'userSpaceOnUse', ...(resolved.radial ? { cx: 12, cy: 12, r: 12 } : resolved.coords) },
                resolved.stops.map((stop, index) => <Stop key={index} offset={stop.offset} stopColor={stop.color} />),
              )}
            </Defs>
          ) : null}
          {style.elements.map(([tag, attributes, tone], index) =>
            createElement(TAGS[tag], {
              key: index,
              ...attributes,
              ...(tone === 'fill' ? style.fillTone : tone === 'stroke' ? style.strokeTone : undefined),
            }),
          )}
          {children}
        </Svg>
      );
    }),
  );
  Component.displayName = name;
  return Component;
}
