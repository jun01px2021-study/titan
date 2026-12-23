import { permanentRedirect } from "next/navigation";

import { PLUS_PAGES } from "@/config/plus-pages";

/** Titan+ perks are set on the Titan+ page, Your perks (#913). */
export default function PlusSettingsRedirect() {
	permanentRedirect(PLUS_PAGES.perks.path);
}
