// Objectives of one game mode (@hype/contracts/game-modes) and the arcade
// tasks the website counts (@hype/contracts/arcade-tasks, #989) need a row in
// law_modules like every other objective: contract tasks and challenges point
// at it. The `law-ensure-mode-modules` job adds the missing ones; a text
// staff changed stays.
import { ARCADE_TASK_RULES } from "@hype/contracts/arcade-tasks";
import { GAME_MODE_OBJECTIVES } from "@hype/contracts/game-modes";
import { LawModuleModel } from "@hype/db";

const DESCRIPTIONS: Readonly<Record<string, string>> = {
	...Object.fromEntries(
		Object.entries(GAME_MODE_OBJECTIVES).map(([code, o]) => [
			code,
			o.description,
		])
	),
	...Object.fromEntries(
		Object.entries(ARCADE_TASK_RULES).map(([code, r]) => [code, r.description])
	),
};

export async function ensureModeModules(): Promise<{ created: string[] }> {
	const codes = Object.keys(DESCRIPTIONS);
	const have = new Set(
		await LawModuleModel.distinct("code", { code: { $in: codes } })
	);
	const created = codes.filter((code) => !have.has(code));
	await Promise.all(
		created.map((code) =>
			LawModuleModel.updateOne(
				{ code },
				{
					$setOnInsert: {
						description: DESCRIPTIONS[code] ?? "",
						special: "-",
					},
				},
				{ upsert: true }
			)
		)
	);
	return { created };
}
