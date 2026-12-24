// On its own, without Vite: apps/web's tests read it too, and the website's
// image is built without the launcher's packages.

/** Where the art of the profile themes is: the launcher has no copy of its own. */
const SITE = "https://titan.tf";
const ART = /(?<=url\(["']?)\/themes\//g;

/** The site's theme styles, with their art read from the website. */
export const withSiteArt = (css: string) =>
	css.replaceAll(ART, `${SITE}/themes/`);
