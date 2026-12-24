// titan-tf2loadout: the weapons the random loadout event draws from (#212), three
// numbers a row: class (TFClassType), weapon slot (GetPlayerWeaponSlot), item
// number. The names follow in the same order. TF2's stock weapons and the normal
// unlocks of each class, one of each kind. Not here: skins and copies of the same
// weapon, the two jumpers (no damage) and the Gunslinger (an Engineer keeps their
// own, random.sp). Declarations only; the rules are in random_pure.sp.

stock const int g_iRandWeapons[] =
{
	// Scout
	1, 0, 200, // Scattergun
	1, 0, 45, // Force-A-Nature
	1, 0, 220, // Shortstop
	1, 0, 448, // Soda Popper
	1, 0, 772, // Baby Face's Blaster
	1, 0, 1103, // Back Scatter
	1, 1, 209, // Pistol
	1, 1, 46, // Bonk! Atomic Punch
	1, 1, 163, // Crit-a-Cola
	1, 1, 222, // Mad Milk
	1, 1, 449, // Winger
	1, 1, 773, // Pretty Boy's Pocket Pistol
	1, 1, 812, // Flying Guillotine
	1, 2, 190, // Bat
	1, 2, 44, // Sandman
	1, 2, 317, // Candy Cane
	1, 2, 325, // Boston Basher
	1, 2, 349, // Sun-on-a-Stick
	1, 2, 355, // Fan O'War
	1, 2, 450, // Atomizer
	1, 2, 648, // Wrap Assassin

	// Sniper
	2, 0, 201, // Sniper Rifle
	2, 0, 56, // Huntsman
	2, 0, 230, // Sydney Sleeper
	2, 0, 402, // Bazaar Bargain
	2, 0, 526, // Machina
	2, 0, 752, // Hitman's Heatmaker
	2, 0, 1098, // Classic
	2, 1, 203, // SMG
	2, 1, 57, // Razorback
	2, 1, 58, // Jarate
	2, 1, 231, // Darwin's Danger Shield
	2, 1, 642, // Cozy Camper
	2, 1, 751, // Cleaner's Carbine
	2, 2, 193, // Kukri
	2, 2, 171, // Tribalman's Shiv
	2, 2, 232, // Bushwacka
	2, 2, 401, // Shahanshah

	// Soldier
	3, 0, 205, // Rocket Launcher
	3, 0, 127, // Direct Hit
	3, 0, 228, // Black Box
	3, 0, 414, // Liberty Launcher
	3, 0, 441, // Cow Mangler 5000
	3, 0, 730, // Beggar's Bazooka
	3, 0, 1104, // Air Strike
	3, 1, 199, // Shotgun
	3, 1, 129, // Buff Banner
	3, 1, 133, // Gunboats
	3, 1, 226, // Battalion's Backup
	3, 1, 354, // Concheror
	3, 1, 415, // Reserve Shooter
	3, 1, 442, // Righteous Bison
	3, 1, 444, // Mantreads
	3, 1, 1101, // B.A.S.E. Jumper
	3, 1, 1153, // Panic Attack
	3, 2, 196, // Shovel
	3, 2, 128, // Equalizer
	3, 2, 154, // Pain Train
	3, 2, 357, // Half-Zatoichi
	3, 2, 416, // Market Gardener
	3, 2, 447, // Disciplinary Action
	3, 2, 775, // Escape Plan

	// Demoman
	4, 0, 206, // Grenade Launcher
	4, 0, 308, // Loch-n-Load
	4, 0, 405, // Ali Baba's Wee Booties
	4, 0, 996, // Loose Cannon
	4, 0, 1101, // B.A.S.E. Jumper
	4, 0, 1151, // Iron Bomber
	4, 1, 207, // Stickybomb Launcher
	4, 1, 130, // Scottish Resistance
	4, 1, 131, // Chargin' Targe
	4, 1, 406, // Splendid Screen
	4, 1, 1099, // Tide Turner
	4, 1, 1150, // Quickiebomb Launcher
	4, 2, 191, // Bottle
	4, 2, 132, // Eyelander
	4, 2, 154, // Pain Train
	4, 2, 172, // Scotsman's Skullcutter
	4, 2, 307, // Ullapool Caber
	4, 2, 327, // Claidheamh Mor
	4, 2, 357, // Half-Zatoichi
	4, 2, 404, // Persian Persuader

	// Medic
	5, 0, 204, // Syringe Gun
	5, 0, 36, // Blutsauger
	5, 0, 305, // Crusader's Crossbow
	5, 0, 412, // Overdose
	5, 1, 211, // Medi Gun
	5, 1, 35, // Kritzkrieg
	5, 1, 411, // Quick-Fix
	5, 1, 998, // Vaccinator
	5, 2, 198, // Bonesaw
	5, 2, 37, // Ubersaw
	5, 2, 173, // Vita-Saw
	5, 2, 304, // Amputator
	5, 2, 413, // Solemn Vow

	// Heavy
	6, 0, 202, // Minigun
	6, 0, 41, // Natascha
	6, 0, 312, // Brass Beast
	6, 0, 424, // Tomislav
	6, 0, 811, // Huo-Long Heater
	6, 1, 199, // Shotgun
	6, 1, 42, // Sandvich
	6, 1, 159, // Dalokohs Bar
	6, 1, 311, // Buffalo Steak Sandvich
	6, 1, 425, // Family Business
	6, 1, 1153, // Panic Attack
	6, 1, 1190, // Second Banana
	6, 2, 195, // Fists
	6, 2, 43, // Killing Gloves of Boxing
	6, 2, 239, // Gloves of Running Urgently
	6, 2, 310, // Warrior's Spirit
	6, 2, 331, // Fists of Steel
	6, 2, 426, // Eviction Notice
	6, 2, 656, // Holiday Punch

	// Pyro
	7, 0, 208, // Flame Thrower
	7, 0, 40, // Backburner
	7, 0, 215, // Degreaser
	7, 0, 594, // Phlogistinator
	7, 0, 1178, // Dragon's Fury
	7, 1, 199, // Shotgun
	7, 1, 39, // Flare Gun
	7, 1, 351, // Detonator
	7, 1, 415, // Reserve Shooter
	7, 1, 595, // Manmelter
	7, 1, 740, // Scorch Shot
	7, 1, 1153, // Panic Attack
	7, 1, 1179, // Thermal Thruster
	7, 1, 1180, // Gas Passer
	7, 2, 192, // Fire Axe
	7, 2, 38, // Axtinguisher
	7, 2, 153, // Homewrecker
	7, 2, 214, // Powerjack
	7, 2, 326, // Back Scratcher
	7, 2, 348, // Sharpened Volcano Fragment
	7, 2, 593, // Third Degree
	7, 2, 813, // Neon Annihilator
	7, 2, 1181, // Hot Hand

	// Spy
	8, 0, 210, // Revolver
	8, 0, 61, // Ambassador
	8, 0, 224, // L'Etranger
	8, 0, 460, // Enforcer
	8, 0, 525, // Diamondback
	8, 2, 194, // Knife
	8, 2, 225, // Your Eternal Reward
	8, 2, 356, // Conniver's Kunai
	8, 2, 461, // Big Earner
	8, 2, 649, // Spy-cicle
	8, 4, 212, // Invis Watch
	8, 4, 59, // Dead Ringer
	8, 4, 60, // Cloak and Dagger

	// Engineer
	9, 0, 199, // Shotgun
	9, 0, 141, // Frontier Justice
	9, 0, 527, // Widowmaker
	9, 0, 588, // Pomson 6000
	9, 0, 997, // Rescue Ranger
	9, 0, 1153, // Panic Attack
	9, 1, 209, // Pistol
	9, 1, 140, // Wrangler
	9, 1, 528, // Short Circuit
	9, 2, 197, // Wrench
	9, 2, 155, // Southern Hospitality
	9, 2, 329, // Jag
	9, 2, 589 // Eureka Effect
};

// Same order as g_iRandWeapons.
stock const char g_sRandNames[][] =
{
	// Scout
	"Scattergun",
	"Force-A-Nature",
	"Shortstop",
	"Soda Popper",
	"Baby Face's Blaster",
	"Back Scatter",
	"Pistol",
	"Bonk! Atomic Punch",
	"Crit-a-Cola",
	"Mad Milk",
	"Winger",
	"Pretty Boy's Pocket Pistol",
	"Flying Guillotine",
	"Bat",
	"Sandman",
	"Candy Cane",
	"Boston Basher",
	"Sun-on-a-Stick",
	"Fan O'War",
	"Atomizer",
	"Wrap Assassin",

	// Sniper
	"Sniper Rifle",
	"Huntsman",
	"Sydney Sleeper",
	"Bazaar Bargain",
	"Machina",
	"Hitman's Heatmaker",
	"Classic",
	"SMG",
	"Razorback",
	"Jarate",
	"Darwin's Danger Shield",
	"Cozy Camper",
	"Cleaner's Carbine",
	"Kukri",
	"Tribalman's Shiv",
	"Bushwacka",
	"Shahanshah",

	// Soldier
	"Rocket Launcher",
	"Direct Hit",
	"Black Box",
	"Liberty Launcher",
	"Cow Mangler 5000",
	"Beggar's Bazooka",
	"Air Strike",
	"Shotgun",
	"Buff Banner",
	"Gunboats",
	"Battalion's Backup",
	"Concheror",
	"Reserve Shooter",
	"Righteous Bison",
	"Mantreads",
	"B.A.S.E. Jumper",
	"Panic Attack",
	"Shovel",
	"Equalizer",
	"Pain Train",
	"Half-Zatoichi",
	"Market Gardener",
	"Disciplinary Action",
	"Escape Plan",

	// Demoman
	"Grenade Launcher",
	"Loch-n-Load",
	"Ali Baba's Wee Booties",
	"Loose Cannon",
	"B.A.S.E. Jumper",
	"Iron Bomber",
	"Stickybomb Launcher",
	"Scottish Resistance",
	"Chargin' Targe",
	"Splendid Screen",
	"Tide Turner",
	"Quickiebomb Launcher",
	"Bottle",
	"Eyelander",
	"Pain Train",
	"Scotsman's Skullcutter",
	"Ullapool Caber",
	"Claidheamh Mor",
	"Half-Zatoichi",
	"Persian Persuader",

	// Medic
	"Syringe Gun",
	"Blutsauger",
	"Crusader's Crossbow",
	"Overdose",
	"Medi Gun",
	"Kritzkrieg",
	"Quick-Fix",
	"Vaccinator",
	"Bonesaw",
	"Ubersaw",
	"Vita-Saw",
	"Amputator",
	"Solemn Vow",

	// Heavy
	"Minigun",
	"Natascha",
	"Brass Beast",
	"Tomislav",
	"Huo-Long Heater",
	"Shotgun",
	"Sandvich",
	"Dalokohs Bar",
	"Buffalo Steak Sandvich",
	"Family Business",
	"Panic Attack",
	"Second Banana",
	"Fists",
	"Killing Gloves of Boxing",
	"Gloves of Running Urgently",
	"Warrior's Spirit",
	"Fists of Steel",
	"Eviction Notice",
	"Holiday Punch",

	// Pyro
	"Flame Thrower",
	"Backburner",
	"Degreaser",
	"Phlogistinator",
	"Dragon's Fury",
	"Shotgun",
	"Flare Gun",
	"Detonator",
	"Reserve Shooter",
	"Manmelter",
	"Scorch Shot",
	"Panic Attack",
	"Thermal Thruster",
	"Gas Passer",
	"Fire Axe",
	"Axtinguisher",
	"Homewrecker",
	"Powerjack",
	"Back Scratcher",
	"Sharpened Volcano Fragment",
	"Third Degree",
	"Neon Annihilator",
	"Hot Hand",

	// Spy
	"Revolver",
	"Ambassador",
	"L'Etranger",
	"Enforcer",
	"Diamondback",
	"Knife",
	"Your Eternal Reward",
	"Conniver's Kunai",
	"Big Earner",
	"Spy-cicle",
	"Invis Watch",
	"Dead Ringer",
	"Cloak and Dagger",

	// Engineer
	"Shotgun",
	"Frontier Justice",
	"Widowmaker",
	"Pomson 6000",
	"Rescue Ranger",
	"Panic Attack",
	"Pistol",
	"Wrangler",
	"Short Circuit",
	"Wrench",
	"Southern Hospitality",
	"Jag",
	"Eureka Effect"
};
