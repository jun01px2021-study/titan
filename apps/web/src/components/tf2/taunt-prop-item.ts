// The prop a merc plays a TF2 taunt with (a banjo, a scooter), as the stage
// puts it on him. No React here.

import {
	type CatalogEntry,
	type StageItem,
	type TfClass,
	tauntClipsFor,
} from "@hype/tf-stage";

/** The prop of a taunt item, from the file tools/tf-assets/taunt_props.py makes
 * for the class. */
export const propItem = (cls: TfClass, defindex: number): StageItem => ({
	model: `taunts/${defindex}/${cls}`,
	prop: true,
});

/** Whether the taunt has a prop whose model is made: the converter goes by the
 * table of taunt animations, which a new taunt is not in yet. */
export const hasPropModel = (
	{ np }: Pick<CatalogEntry, "np">,
	cls: string,
	defindex: number
): boolean => Boolean(np) && tauntClipsFor(defindex, cls).length > 0;
