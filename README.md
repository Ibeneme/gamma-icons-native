# tonal-icons-react-native

SVG icons for React Native and Expo in four styles: outline, solid, duotone and gradient. Typed, no native code of its own, no runtime dependencies. Works in Expo Go.

On the web, use [`tonal-icons-react`](https://github.com/Ibeneme/tonal-icons-react). It has the same icon names and nearly the same props.

**Expo**

```bash
npx expo install react-native-svg
```

```bash
npm install tonal-icons-react-native
```

**Bare React Native**

```bash
npm install tonal-icons-react-native react-native-svg
```

```bash
npx pod-install
```

```tsx
import { Bell, Heart, Home, IconProvider } from 'tonal-icons-react-native';

<Home />
<Home size={32} color="#2563eb" />
<Heart variant="solid" color="crimson" />
<Bell variant="duotone" secondaryColor="orange" secondaryOpacity={0.4} />
<Home gradient={{ colors: ['#f0f', '#0ff'], angle: 90, applyTo: 'both' }} />
```

React Native has no `currentColor`, so icons are black unless told otherwise. Set the colour once for dark mode:

```tsx
const dark = useColorScheme() === 'dark';

<IconProvider value={{ color: dark ? '#fff' : '#111', size: 20 }}>
  <App />
</IconProvider>
```

**Icons:** `ArrowRight` `Bell` `Check` `Heart` `Home` `Lock` `Mail` `Moon` `Plus` `Search` `Settings` `Star` `Sun` `Trash` `User` `X`

## Props

| Prop | Default | Notes |
| --- | --- | --- |
| `size` | `24` | Number |
| `color` | `#000000` | |
| `variant` | `outline` | `outline`, `solid`, `duotone`, `gradient` |
| `strokeWidth` | `2` | Number |
| `absoluteStrokeWidth` | `false` | Same thickness on screen at every size |
| `strokeLinecap`, `strokeLinejoin` | `round` | |
| `secondaryColor`, `secondaryOpacity` | `color`, `0.3` | Duotone only |
| `gradient` | | `{ type, colors, angle, applyTo }`. Implies the gradient variant |
| `className` | | Passed to `Svg`. See below |

Every other `react-native-svg` `Svg` prop (`style`, `onPress`, `testID`), and `ref`, goes to `Svg`.

- **Gradient `angle`** works as in CSS: 0 points up, 90 points right, 135 is the default. `applyTo` is `stroke` (default), `fill` or `both`. Icons made only of lines, such as `Check`, use their solid shape for `fill`.
- **Bad values** (negative or `NaN` sizes, empty `colors`) fall back to the default. A single colour paints flat.
- **Accessibility:** icons are hidden from screen readers unless you pass `accessibilityLabel`. Label any icon that has `onPress`.
- **Performance:** define a `gradient` object outside the component, or memoize it. An inline one re-renders the icon with its parent.
- **`className`** is typed and forwarded, but does nothing by itself. Your styling library has to turn it into a style, for example with NativeWind's `cssInterop`. Text colour classes do not reach `color` unless you map them.

## Your own icons

```tsx
import { createIcon } from 'tonal-icons-react-native';

export const Minus = createIcon('Minus', {
  outline: [['path', { d: 'M5 12h14' }]],
  solid: [['path', { d: 'M5 11h14v2H5z' }, 'fill']],
});
```

To add one to this package, put 24x24 files at `icons/outline/<name>.svg` and `icons/solid/<name>.svg`, then run `npm run generate`. Mark areas duotone should tint with `data-tone="fill"`. If there are none, add `icons/duotone/<name>.svg` and mark a line with `data-tone="stroke"`. Cut holes by drawing the inner path in the opposite direction, not with `fill-rule`. The generator only lets shapes and geometry through, so scripts, handlers and links never reach the output.

## Releasing

`npm run verify` runs every check: generate, lint, types, build, tests, audit, publint, attw, bundle size, tarball and consumer checks, and a publish dry run.

**Before you push**

- [ ] `npm run changeset` if users will notice the change (patch for fixes, minor for features, major for breaking changes)
- [ ] `npm run verify` exits with 0
- [ ] `git status` shows nothing unexpected

```bash
git push origin main
```

**First publish.** Trusted Publishing is set up on a package that already exists, so the first one is by hand:

- [ ] Turn on 2FA for your npm account
- [ ] Make the GitHub repository public, which provenance needs

```bash
npm login
npm run verify
npm publish
```

- [ ] On npmjs.com, in the package settings, add a Trusted Publisher: GitHub Actions, this repository, workflow `release.yml`
- [ ] Then set publishing access to require 2FA and disallow tokens

**Every release after that**

```bash
npm run bump
npm run verify
git commit -am "Release vX.Y.Z"
git push origin main
gh release create vX.Y.Z --generate-notes
```

The GitHub release starts `release.yml`, which verifies again and publishes with provenance.

## License

MIT
