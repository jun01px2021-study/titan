/**
 * The ground of guild land, drawn from the farm's own TF2 art: the furrows,
 * the crop in rows at the stage it has, and the banner of the guild on its
 * post. Used large for the player's own guild and small on the map.
 */
import type { GuildLandPlot } from "@hype/contracts/farm-guild-land";
import { cn } from "@hype/ui/lib/utils";

import { GuildBanner } from "@/components/guilds-hq/banner/guild-banner";

import { CropArt, type FarmStage } from "./farm-art-crops";

const PLANTS = [1, 2, 3, 4, 5] as const;
const ROWS = ["back", "middle", "front"] as const;

function Row({
	crop,
	plants,
	row,
}: {
	crop: NonNullable<GuildLandPlot["crop"]>;
	plants: readonly number[];
	row: (typeof ROWS)[number];
}) {
	return (
		<div className="gl-row" data-row={row}>
			{plants.map((plant) => (
				<CropArt
					className="gl-plant"
					id={crop.id}
					key={plant}
					stage={crop.stage as FarmStage}
				/>
			))}
		</div>
	);
}

export function GuildGround({
	className,
	plot,
	size,
}: {
	className?: string;
	plot: Pick<GuildLandPlot, "crop" | "guild">;
	size: "field" | "tile";
}) {
	const { crop, guild } = plot;
	const field = size === "field";
	return (
		<div aria-hidden="true" className={cn("gl-ground", className)}>
			{crop
				? (field ? ROWS : ROWS.slice(2)).map((row) => (
						<Row
							crop={crop}
							key={row}
							plants={field ? PLANTS : PLANTS.slice(0, 3)}
							row={row}
						/>
					))
				: null}
			{guild ? (
				<GuildBanner
					className="gl-banner"
					flag={guild}
					size={field ? "lg" : "md"}
				/>
			) : null}
		</div>
	);
}
