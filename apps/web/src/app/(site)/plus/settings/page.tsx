import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

/** Titan+ perks are set on the Titan+ page, Your perks (#913). */
export default function PlusSettingsRedirect() {
	permanentRedirect("/plus?tab=perks" as Route);
}
