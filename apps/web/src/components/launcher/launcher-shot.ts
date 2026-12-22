/**
 * The picture of the launcher in its banners: a capture of the installed
 * Titan Launcher's real window, signed out (never a mock-up). It comes from
 * .github/workflows/launcher-shots.yml (home-dark.png); run it again after the
 * launcher's look changes and save the new files under the same names in
 * apps/web/public/launcher.
 */
export const LAUNCHER_SHOT = {
	height: 760,
	sizes: "(min-width: 1024px) 850px, 610px",
	width: 1180,
	widths: [900, 1700],
} as const;

export const launcherShotSrc = (
	width: (typeof LAUNCHER_SHOT.widths)[number]
) => `/launcher/home-${width}.webp`;
