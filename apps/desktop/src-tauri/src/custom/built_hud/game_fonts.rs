//! TF2's own two HUD fonts for the builder's board, read from the player's
//! game: they are Valve's, so the launcher doesn't come with them.

use std::path::Path;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Serialize;

use super::design::small;

/// The family the board uses, and TF2's file in `tf/resource`, lowercase.
const FONTS: [(&str, &str); 2] = [("TF2 Build", "tf2build.ttf"), ("TF2 Secondary", "tf2secondary.ttf")];
/// Several times the size of either.
const MAX_BYTES: u64 = 512 * 1024;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct GameFont {
    /// Base64.
    pub data: String,
    pub family: &'static str,
}

/// The ones this TF2 has. The board falls back to another font for the rest.
pub fn read(tf_dir: &Path) -> Vec<GameFont> {
    let Ok(resource) = std::fs::read_dir(tf_dir.join("resource")) else {
        return Vec::new();
    };
    // TF2's own names have capitals, which count on Linux.
    let files: Vec<_> = resource
        .flatten()
        .map(|entry| (entry.file_name().to_string_lossy().to_ascii_lowercase(), entry.path()))
        .collect();
    let font = |(family, file): (&'static str, &str)| {
        let (_, path) = files.iter().find(|(name, _)| name == file)?;
        let data = STANDARD.encode(small(path, MAX_BYTES)?);
        Some(GameFont { data, family })
    };
    FONTS.into_iter().filter_map(font).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_fonts_this_tf2_has() {
        let tf = tempfile::tempdir().expect("tempdir");
        assert!(read(tf.path()).is_empty());

        let resource = tf.path().join("resource");
        std::fs::create_dir(&resource).expect("mkdir");
        std::fs::write(resource.join("TF2Build.ttf"), [0, 1, 2, 3]).expect("write");
        std::fs::write(resource.join("tf2.ttf"), "other").expect("write");
        let build = GameFont {
            data: "AAECAw==".to_owned(),
            family: "TF2 Build",
        };
        assert_eq!(read(tf.path()), std::slice::from_ref(&build));

        // Too large to be the font it should be.
        std::fs::File::create(resource.join("tf2secondary.ttf"))
            .and_then(|file| file.set_len(MAX_BYTES + 1))
            .expect("write");
        assert_eq!(read(tf.path()), [build]);
    }
}
