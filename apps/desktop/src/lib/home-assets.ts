// What the Home page bundles at build time, with no second copy in the repo:
// the community pictures of the website's "This is Titan" reel (their list
// and alt text from apps/web, the files from apps/web/public).
import { BOTTOM, TOP } from "../../../web/src/components/landing/scenes";

const SCENE_DIR = "../../../web/public/landing/scenes/";
const SCENE_FILES = import.meta.glob<string>(
	"../../../web/public/landing/scenes/*.webp",
	{ eager: true, import: "default", query: "?url" }
);

export interface HomeScene {
	alt: string;
	caption?: string;
	file: string;
	src: string;
}

export const SCENES: HomeScene[] = [...TOP, ...BOTTOM].flatMap((scene) => {
	const src = SCENE_FILES[`${SCENE_DIR}${scene.file}.webp`];
	return src
		? [{ alt: scene.alt, caption: scene.caption, file: scene.file, src }]
		: [];
});
