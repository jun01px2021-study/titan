//! Every setting on the page: the console variables behind it, what TF2 has
//! without the launcher, and the values it can take.
//!
//! Names, limits and defaults come from Valve's own TF2 code
//! (ValveSoftware/source-sdk-2013) and, for the engine's, from a list of
//! TF2's `cvarlist` (mastercomfig, `cvarlist_win.md`). Each is the player's
//! own: none needs `sv_cheats`, and none reaches into the running game.
//!
//! The words for them are in `src/lib/game-settings.ts`, by the same ids.

use serde::Serialize;

pub struct Cvar {
    pub name: &'static str,
    pub default: &'static str,
    /// TF2 keeps it in its own `config.cfg`, so undoing has to write it back.
    pub saved: bool,
}

const fn saved(name: &'static str, default: &'static str) -> Cvar {
    Cvar {
        name,
        default,
        saved: true,
    }
}

/// Back to TF2's default at every start.
const fn unsaved(name: &'static str, default: &'static str) -> Cvar {
    Cvar {
        name,
        default,
        saved: false,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Group {
    View,
    Crosshair,
    Hits,
    Playing,
    Graphics,
    Network,
}

/// One entry of a list: a value for each of the setting's cvars, in order.
pub struct Choice {
    pub id: &'static str,
    pub values: &'static [&'static str],
}

pub enum Kind {
    Switch { on: &'static str, off: &'static str },
    Slider { min: f64, max: f64, step: f64 },
    Choice(&'static [Choice]),
}

const SWITCH: Kind = Kind::Switch { on: "1", off: "0" };
/// 0 to 1, shown as a percentage.
const VOLUME: Kind = Kind::Slider {
    min: 0.0,
    max: 1.0,
    step: 0.05,
};

pub struct Setting {
    pub id: &'static str,
    pub group: Group,
    pub cvars: &'static [Cvar],
    pub kind: Kind,
}

/// TF2's own hit sounds, for a hit and for a kill.
const SOUNDS: &[Choice] = &[
    Choice {
        id: "default",
        values: &["0"],
    },
    Choice {
        id: "electro",
        values: &["1"],
    },
    Choice {
        id: "notes",
        values: &["2"],
    },
    Choice {
        id: "percussion",
        values: &["3"],
    },
    Choice {
        id: "retro",
        values: &["4"],
    },
    Choice {
        id: "space",
        values: &["5"],
    },
    Choice {
        id: "beepo",
        values: &["6"],
    },
    Choice {
        id: "vortex",
        values: &["7"],
    },
    Choice {
        id: "squasher",
        values: &["8"],
    },
];

pub static SETTINGS: &[Setting] = &[
    Setting {
        id: "fov",
        group: Group::View,
        cvars: &[saved("fov_desired", "90")],
        kind: Kind::Slider {
            min: 75.0,
            max: 90.0,
            step: 1.0,
        },
    },
    Setting {
        id: "weaponFov",
        group: Group::View,
        cvars: &[saved("viewmodel_fov", "54")],
        kind: Kind::Slider {
            min: 54.0,
            max: 90.0,
            step: 1.0,
        },
    },
    Setting {
        id: "smallWeapons",
        group: Group::View,
        cvars: &[saved("tf_use_min_viewmodels", "0")],
        kind: SWITCH,
    },
    Setting {
        id: "drawWeapon",
        group: Group::View,
        cvars: &[unsaved("r_drawviewmodel", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "leftHanded",
        group: Group::View,
        cvars: &[saved("cl_flipviewmodels", "0")],
        kind: SWITCH,
    },
    Setting {
        id: "crosshair",
        group: Group::Crosshair,
        cvars: &[saved("cl_crosshair_file", "")],
        kind: Kind::Choice(&[
            Choice {
                id: "weapon",
                values: &[""],
            },
            Choice {
                id: "crosshair1",
                values: &["crosshair1"],
            },
            Choice {
                id: "crosshair2",
                values: &["crosshair2"],
            },
            Choice {
                id: "crosshair3",
                values: &["crosshair3"],
            },
            Choice {
                id: "crosshair4",
                values: &["crosshair4"],
            },
            Choice {
                id: "crosshair5",
                values: &["crosshair5"],
            },
            Choice {
                id: "crosshair6",
                values: &["crosshair6"],
            },
            Choice {
                id: "crosshair7",
                values: &["crosshair7"],
            },
        ]),
    },
    Setting {
        id: "crosshairSize",
        group: Group::Crosshair,
        cvars: &[saved("cl_crosshair_scale", "32")],
        kind: Kind::Slider {
            min: 16.0,
            max: 64.0,
            step: 1.0,
        },
    },
    Setting {
        id: "crosshairColour",
        group: Group::Crosshair,
        cvars: &[
            saved("cl_crosshair_red", "200"),
            saved("cl_crosshair_green", "200"),
            saved("cl_crosshair_blue", "200"),
        ],
        kind: Kind::Choice(&[
            Choice {
                id: "grey",
                values: &["200", "200", "200"],
            },
            Choice {
                id: "white",
                values: &["255", "255", "255"],
            },
            Choice {
                id: "green",
                values: &["0", "255", "0"],
            },
            Choice {
                id: "cyan",
                values: &["0", "255", "255"],
            },
            Choice {
                id: "yellow",
                values: &["255", "255", "0"],
            },
            Choice {
                id: "orange",
                values: &["255", "128", "0"],
            },
            Choice {
                id: "red",
                values: &["255", "0", "0"],
            },
            Choice {
                id: "pink",
                values: &["255", "0", "255"],
            },
        ]),
    },
    Setting {
        id: "damageNumbers",
        group: Group::Hits,
        cvars: &[saved("hud_combattext", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "addUpDamage",
        group: Group::Hits,
        cvars: &[saved("hud_combattext_batching", "0")],
        kind: SWITCH,
    },
    Setting {
        id: "hitSound",
        group: Group::Hits,
        cvars: &[saved("tf_dingalingaling", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "hitSoundKind",
        group: Group::Hits,
        cvars: &[saved("tf_dingalingaling_effect", "0")],
        kind: Kind::Choice(SOUNDS),
    },
    Setting {
        id: "hitVolume",
        group: Group::Hits,
        cvars: &[saved("tf_dingaling_volume", "0.75")],
        kind: VOLUME,
    },
    Setting {
        id: "killSound",
        group: Group::Hits,
        cvars: &[saved("tf_dingalingaling_lasthit", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "killSoundKind",
        group: Group::Hits,
        cvars: &[saved("tf_dingalingaling_last_effect", "0")],
        kind: Kind::Choice(SOUNDS),
    },
    Setting {
        id: "killVolume",
        group: Group::Hits,
        cvars: &[saved("tf_dingaling_lasthit_volume", "0.75")],
        kind: VOLUME,
    },
    Setting {
        id: "fastSwitch",
        group: Group::Playing,
        cvars: &[saved("hud_fastswitch", "0")],
        kind: SWITCH,
    },
    Setting {
        id: "autoReload",
        group: Group::Playing,
        cvars: &[saved("cl_autoreload", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "rezoom",
        group: Group::Playing,
        cvars: &[saved("cl_autorezoom", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "medigunToggle",
        group: Group::Playing,
        cvars: &[saved("tf_medigun_autoheal", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "medicCalls",
        group: Group::Playing,
        cvars: &[saved("hud_medicautocallers", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "rawMouse",
        group: Group::Playing,
        cvars: &[saved("m_rawinput", "1")],
        kind: SWITCH,
    },
    Setting {
        id: "colourblind",
        group: Group::Playing,
        cvars: &[saved("tf_colorblindassist", "0")],
        kind: SWITCH,
    },
    Setting {
        id: "graphics",
        group: Group::Graphics,
        cvars: &[
            saved("mat_picmip", "0"),
            saved("r_rootlod", "0"),
            saved("r_shadowrendertotexture", "1"),
            saved("mat_motion_blur_enabled", "1"),
            unsaved("r_shadows", "1"),
            unsaved("cl_ejectbrass", "1"),
            unsaved("r_drawdetailprops", "1"),
            unsaved("cl_ragdoll_physics_enable", "1"),
            unsaved("r_3dsky", "1"),
        ],
        kind: Kind::Choice(&[
            Choice {
                id: "best",
                values: &["0", "0", "1", "1", "1", "1", "1", "1", "1"],
            },
            Choice {
                id: "balanced",
                values: &["1", "1", "0", "0", "1", "1", "1", "1", "1"],
            },
            Choice {
                id: "fastest",
                values: &["2", "2", "0", "0", "0", "0", "0", "0", "0"],
            },
        ]),
    },
    Setting {
        id: "frameLimit",
        group: Group::Graphics,
        cvars: &[unsaved("fps_max", "400")],
        kind: Kind::Choice(&[
            Choice {
                id: "fps60",
                values: &["60"],
            },
            Choice {
                id: "fps120",
                values: &["120"],
            },
            Choice {
                id: "fps144",
                values: &["144"],
            },
            Choice {
                id: "fps165",
                values: &["165"],
            },
            Choice {
                id: "fps240",
                values: &["240"],
            },
            Choice {
                id: "fps300",
                values: &["300"],
            },
            Choice {
                id: "fps400",
                values: &["400"],
            },
            Choice {
                id: "none",
                values: &["0"],
            },
        ]),
    },
    Setting {
        id: "showFps",
        group: Group::Graphics,
        cvars: &[unsaved("cl_showfps", "0")],
        kind: SWITCH,
    },
    Setting {
        id: "weather",
        group: Group::Graphics,
        cvars: &[saved("tf_particles_disable_weather", "0")],
        kind: Kind::Switch { on: "0", off: "1" },
    },
    Setting {
        id: "network",
        group: Group::Network,
        cvars: &[
            saved("cl_cmdrate", "30"),
            saved("cl_updaterate", "20"),
            saved("cl_interp", "0.1"),
            saved("cl_interp_ratio", "2"),
            saved("rate", "80000"),
        ],
        kind: Kind::Choice(&[
            Choice {
                id: "tf2",
                values: &["30", "20", "0.1", "2", "80000"],
            },
            Choice {
                id: "smooth",
                values: &["66", "66", "0.0303", "2", "262144"],
            },
            Choice {
                id: "steady",
                values: &["66", "66", "0.0152", "1", "262144"],
            },
            Choice {
                id: "unsteady",
                values: &["66", "66", "0.0455", "3", "262144"],
            },
        ]),
    },
];

pub fn find(id: &str) -> Option<&'static Setting> {
    SETTINGS.iter().find(|s| s.id == id)
}

pub fn cvar(name: &str) -> Option<&'static Cvar> {
    SETTINGS
        .iter()
        .flat_map(|s| s.cvars)
        .find(|c| c.name == name)
}
