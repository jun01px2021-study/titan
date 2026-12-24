"use client";

import type { ThemeScene } from "@hype/contracts/theme-look";
import { sceneThumbPath } from "@hype/contracts/theme-scenery";

import { DesignThumb } from "@/components/flair/theme-scene";

/** A blend in the colors of one time of the day. */
export function sceneAt(scene: ThemeScene, dark: boolean): ThemeScene {
	if (scene.kind !== "blend") {
		return scene;
	}
	const blend = dark ? scene.night : scene.day;
	return { ...scene, day: blend, night: blend };
}

/** A small still picture of the scene. */
export function Backdrop({
	dark,
	scene,
}: {
	dark: boolean;
	scene: ThemeScene;
}) {
	return scene.kind === "drawn" ? (
		<span
			className="absolute inset-0 bg-center bg-cover"
			style={{
				backgroundImage: `url("${sceneThumbPath(scene.id, dark ? "night" : "day")}")`,
			}}
		/>
	) : (
		<DesignThumb
			className="absolute inset-0 size-full"
			scene={sceneAt(scene, dark)}
		/>
	);
}
