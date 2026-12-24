// The docs page about pets waits for PETS_PUBLIC. Both docs loaders (the web
// app's /docs and the docs app) leave the file out while it is false, so it is
// in no menu, search, sitemap or llms.txt and its address answers 404.
import { PETS_PUBLIC } from "../pets";

/** The page, relative to the docs' content folder. */
export const PETS_DOC = "economy/pets.mdx";

/** Whether the docs show this file of their content folder. */
export function isPublicDoc(path: string): boolean {
	return PETS_PUBLIC || path.replaceAll("\\", "/") !== PETS_DOC;
}
