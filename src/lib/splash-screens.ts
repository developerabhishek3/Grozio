/** Dark green behind the splash artwork. Keep in sync with .app-splash in globals.css. */
export const SPLASH_BACKGROUND = "#01230a";

/** iPhone portrait screens as [CSS width, CSS height, pixel ratio]. iOS needs an exact-size image for each. */
export const SPLASH_SCREENS = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [414, 736, 3],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
] as const;

export const splashFile = (width: number, height: number, ratio: number) => `iphone-${width * ratio}x${height * ratio}.png`;

export const APPLE_STARTUP_IMAGES = SPLASH_SCREENS.map(([width, height, ratio]) => ({
  url: `/splash/${splashFile(width, height, ratio)}`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));
