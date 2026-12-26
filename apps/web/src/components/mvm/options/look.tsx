"use client";

// The icon and colour of every kind of option in the Mission Maker (#1618):
// one family per subject, the same everywhere, so fire is always an orange
// flame. TF2's own art where the game has it. Never colour alone: the icon
// and the label say it too.

import { cn } from "@hype/ui/lib/utils";
import {
	ActivityIcon,
	ArrowDownIcon,
	ArrowLeftIcon,
	ArrowLeftRightIcon,
	ArrowRightIcon,
	ArrowUpFromLineIcon,
	ArrowUpIcon,
	BanIcon,
	BombIcon,
	BookOpenIcon,
	BotIcon,
	BrainIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	ChevronsRightIcon,
	CircleArrowUpIcon,
	CircleDashedIcon,
	CloudLightningIcon,
	CodeXmlIcon,
	ComponentIcon,
	CrosshairIcon,
	CrownIcon,
	DicesIcon,
	DropletIcon,
	EqualIcon,
	EyeIcon,
	EyeOffIcon,
	FileIcon,
	FlagIcon,
	FlameIcon,
	FocusIcon,
	FootprintsIcon,
	GaugeIcon,
	GhostIcon,
	HammerIcon,
	HandIcon,
	HashIcon,
	InfinityIcon,
	ListTodoIcon,
	LocateFixedIcon,
	type LucideIcon,
	MapIcon,
	MapPinIcon,
	MegaphoneIcon,
	MessageSquareIcon,
	OctagonXIcon,
	PackagePlusIcon,
	PaletteIcon,
	PlugIcon,
	RefreshCwIcon,
	RocketIcon,
	ScalingIcon,
	ScrollTextIcon,
	SettingsIcon,
	ShirtIcon,
	SkullIcon,
	SlidersHorizontalIcon,
	SmileIcon,
	SnailIcon,
	SwordsIcon,
	TagIcon,
	ThumbsDownIcon,
	ThumbsUpIcon,
	TimerIcon,
	UmbrellaIcon,
	UsersIcon,
	Volume2Icon,
	WavesIcon,
	WindIcon,
	WorkflowIcon,
	ZapIcon,
} from "lucide-react";

const TONES = {
	amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
	blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
	cyan: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
	green: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
	indigo: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
	lime: "bg-lime-500/15 text-lime-700 dark:text-lime-300",
	orange: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
	pink: "bg-pink-500/15 text-pink-700 dark:text-pink-300",
	plain: "bg-tint-strong text-foreground",
	purple: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
	red: "bg-red-500/15 text-red-700 dark:text-red-300",
	sky: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
	teal: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
	violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
	yellow: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-300",
} as const;

interface Look {
	/** One-colour TF2 art, drawn in the family's colour. */
	art?: string;
	icon?: LucideIcon;
	label: string;
	/** Full-colour TF2 art, drawn as it is. */
	picture?: string;
	tone: keyof typeof TONES;
}

const HUD = "/hud/tf2";

const LOOKS = {
	accuracy: { icon: CrosshairIcon, label: "Accuracy", tone: "violet" },
	action: { icon: HandIcon, label: "Action", tone: "amber" },
	ai: { icon: BrainIcon, label: "Robot brain", tone: "plain" },
	ammo: { icon: PackagePlusIcon, label: "Ammo", tone: "violet" },
	attributes: {
		icon: SlidersHorizontalIcon,
		label: "Attributes",
		tone: "plain",
	},
	auto: { icon: CircleDashedIcon, label: "Default", tone: "plain" },
	banner: { icon: FlagIcon, label: "Banners", tone: "amber" },
	blast: {
		art: `${HUD}/building-rockets.webp`,
		label: "Explosions",
		tone: "yellow",
	},
	bleed: { icon: DropletIcon, label: "Bleeding", tone: "red" },
	blue: { label: "Blue team", picture: `${HUD}/team-blu.webp`, tone: "blue" },
	bomb: { icon: BombIcon, label: "Bomb", tone: "amber" },
	boss: { icon: SkullIcon, label: "Bosses", tone: "purple" },
	build: { art: `${HUD}/metal.webp`, label: "Building", tone: "teal" },
	bullet: { art: `${HUD}/building-ammo.webp`, label: "Bullets", tone: "sky" },
	call: { icon: MegaphoneIcon, label: "Calls", tone: "amber" },
	charge: { icon: GaugeIcon, label: "Charge", tone: "indigo" },
	cloak: { icon: EyeOffIcon, label: "Cloak", tone: "plain" },
	conditions: { icon: ActivityIcon, label: "Conditions", tone: "indigo" },
	cosmetic: { icon: ShirtIcon, label: "Cosmetics", tone: "purple" },
	count: { icon: HashIcon, label: "How many", tone: "teal" },
	crit: { icon: ZapIcon, label: "Crits", tone: "red" },
	damage: { icon: SwordsIcon, label: "Damage", tone: "pink" },
	death: {
		art: `${HUD}/building-kills.webp`,
		label: "Death",
		tone: "plain",
	},
	dispenser: {
		art: `${HUD}/dispenser.webp`,
		label: "Dispensers",
		tone: "teal",
	},
	down: { icon: ArrowDownIcon, label: "Down", tone: "cyan" },
	endless: { icon: InfinityIcon, label: "Endless", tone: "indigo" },
	entrance: {
		art: `${HUD}/entrance.webp`,
		label: "Teleporter entrances",
		tone: "teal",
	},
	equal: { icon: EqualIcon, label: "Equal", tone: "plain" },
	fight: { icon: SwordsIcon, label: "Fighting", tone: "pink" },
	files: { icon: FileIcon, label: "Files", tone: "plain" },
	fire: { icon: FlameIcon, label: "Fire", tone: "orange" },
	firerate: { icon: ChevronsRightIcon, label: "Fire rate", tone: "violet" },
	giant: { icon: ScalingIcon, label: "Giants", tone: "red" },
	halloween: { icon: GhostIcon, label: "Halloween", tone: "purple" },
	hat: { icon: CrownIcon, label: "Hats", tone: "purple" },
	heal: { art: `${HUD}/health-color.webp`, label: "Healing", tone: "green" },
	health: { art: `${HUD}/health-color.webp`, label: "Health", tone: "green" },
	homing: { icon: LocateFixedIcon, label: "Homing", tone: "violet" },
	item: { art: `${HUD}/glyph/items.webp`, label: "Items", tone: "plain" },
	jump: { icon: ArrowUpFromLineIcon, label: "Jumping", tone: "cyan" },
	knockback: { icon: WindIcon, label: "Knockback", tone: "cyan" },
	left: { icon: ArrowLeftIcon, label: "Left", tone: "cyan" },
	less: { icon: ChevronLeftIcon, label: "Less", tone: "sky" },
	logic: { icon: WorkflowIcon, label: "Logic", tone: "plain" },
	look: { icon: PaletteIcon, label: "Looks", tone: "purple" },
	lose: { icon: OctagonXIcon, label: "Losing", tone: "red" },
	map: { icon: MapIcon, label: "Map", tone: "teal" },
	melee: { icon: HammerIcon, label: "Melee", tone: "pink" },
	messages: { icon: MessageSquareIcon, label: "Messages", tone: "plain" },
	money: {
		label: "Credits",
		picture: "/art/items/mvm-cash-pack.webp",
		tone: "lime",
	},
	more: { icon: ChevronRightIcon, label: "More", tone: "orange" },
	movement: { icon: FootprintsIcon, label: "Movement", tone: "cyan" },
	name: { icon: TagIcon, label: "Name", tone: "plain" },
	no: { icon: ThumbsDownIcon, label: "No", tone: "red" },
	off: { icon: BanIcon, label: "Off", tone: "plain" },
	other: { icon: SettingsIcon, label: "Other", tone: "plain" },
	parachute: { icon: UmbrellaIcon, label: "Parachute", tone: "cyan" },
	players: { icon: UsersIcon, label: "Players", tone: "teal" },
	projectile: { icon: RocketIcon, label: "Projectiles", tone: "violet" },
	random: { icon: DicesIcon, label: "Chance", tone: "amber" },
	red: { label: "Red team", picture: `${HUD}/team-red.webp`, tone: "red" },
	reload: { icon: RefreshCwIcon, label: "Reloading", tone: "violet" },
	resist: {
		label: "Resistances",
		picture: `${HUD}/resist-blu.webp`,
		tone: "blue",
	},
	reverse: { icon: ArrowLeftRightIcon, label: "Reverse", tone: "teal" },
	right: { icon: ArrowRightIcon, label: "Right", tone: "cyan" },
	robot: { icon: BotIcon, label: "Robots", tone: "sky" },
	rules: { icon: ScrollTextIcon, label: "Rules", tone: "plain" },
	sapper: { icon: PlugIcon, label: "Sappers", tone: "indigo" },
	script: { icon: CodeXmlIcon, label: "Map events", tone: "plain" },
	senses: { icon: EyeIcon, label: "Sight and aim", tone: "sky" },
	sentry: { art: `${HUD}/sentry-3.webp`, label: "Sentries", tone: "teal" },
	shock: { icon: CloudLightningIcon, label: "Lightning", tone: "sky" },
	size: { icon: ScalingIcon, label: "Size", tone: "purple" },
	slow: { icon: SnailIcon, label: "Slowing", tone: "sky" },
	sniper: { icon: FocusIcon, label: "Sniping", tone: "violet" },
	sound: { icon: Volume2Icon, label: "Sounds", tone: "sky" },
	spawn: { icon: MapPinIcon, label: "Spawning", tone: "teal" },
	speed: { icon: FootprintsIcon, label: "Speed", tone: "cyan" },
	spell: { icon: BookOpenIcon, label: "Spells", tone: "purple" },
	tank: { label: "Tank", picture: `${HUD}/leaderboard/tank.webp`, tone: "sky" },
	tasks: { icon: ListTodoIcon, label: "Tasks", tone: "indigo" },
	taunt: { icon: SmileIcon, label: "Taunts", tone: "amber" },
	teleport: { art: `${HUD}/exit.webp`, label: "Teleporting", tone: "teal" },
	template: { icon: ComponentIcon, label: "Templates", tone: "plain" },
	timer: { icon: TimerIcon, label: "Timing", tone: "amber" },
	uber: {
		art: `${HUD}/uber-cluster.webp`,
		label: "ÜberCharge",
		tone: "indigo",
	},
	up: { icon: ArrowUpIcon, label: "Up", tone: "cyan" },
	upgrades: { icon: CircleArrowUpIcon, label: "Upgrades", tone: "lime" },
	wave: { icon: WavesIcon, label: "Waves", tone: "sky" },
	weapons: { art: `${HUD}/kills/shotgun.webp`, label: "Weapons", tone: "pink" },
	yes: { icon: ThumbsUpIcon, label: "Yes", tone: "green" },
} as const satisfies Record<string, Look>;

/** The families options belong to; the catalog names them by these. */
export type OptionGroup = keyof typeof LOOKS;

const looks: Readonly<Record<string, Look>> = LOOKS;

export const lookOf = (group: string): Look => looks[group] ?? LOOKS.other;

const SIZES = {
	md: "size-8 rounded-lg [&>*]:size-5",
	sm: "size-6 rounded-md [&>*]:size-4",
} as const;

function Glyph({ look }: { look: Look }) {
	if (look.picture) {
		return (
			// biome-ignore lint/performance/noImgElement: a small fixed icon from public/, served as it is
			<img
				alt=""
				className="object-contain"
				decoding="async"
				draggable={false}
				height={32}
				loading="lazy"
				src={look.picture}
				width={32}
			/>
		);
	}
	if (look.art) {
		return (
			<span
				className="bg-current"
				style={{ mask: `url(${look.art}) center / contain no-repeat` }}
			/>
		);
	}
	const Icon = look.icon ?? SettingsIcon;
	return <Icon />;
}

/** The icon of an option's family. Decoration: the label stands beside it. */
export function OptionIcon({
	art,
	className,
	group,
	size = "sm",
}: {
	/** One-colour TF2 art of this option, in place of its family's icon. */
	art?: string;
	className?: string;
	group: string;
	size?: keyof typeof SIZES;
}) {
	const look = lookOf(group);
	return (
		<span
			aria-hidden
			className={cn(
				"flex shrink-0 items-center justify-center",
				SIZES[size],
				TONES[look.tone],
				className
			)}
		>
			<Glyph look={art ? { art, label: look.label, tone: look.tone } : look} />
		</span>
	);
}
