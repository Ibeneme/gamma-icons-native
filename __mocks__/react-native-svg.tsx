import { Component, createElement, type ReactNode } from 'react';

type Props = { children?: ReactNode };
const host = (name: string) =>
  class extends Component<Props> {
    static displayName = name;
    override render() {
      return createElement(name, this.props);
    }
  };

export const Svg = host('Svg');
export const Path = host('Path');
export const Circle = host('Circle');
export const Rect = host('Rect');
export const Line = host('Line');
export const Polyline = host('Polyline');
export const Polygon = host('Polygon');
export const Defs = host('Defs');
export const LinearGradient = host('LinearGradient');
export const RadialGradient = host('RadialGradient');
export const Stop = host('Stop');
export default Svg;
