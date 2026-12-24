//! What a HUD of the builder is made from: its layout and the font files the
//! player added. It is sent to titan.tf to be built, and kept in two notes in
//! the HUD's own folder, so they move, are parked and are deleted with it.

use std::io::Read;
use std::path::Path;

use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::{Deserialize, Serialize};

use crate::api;
use crate::error::{AppError, AppResult};

/// The layout alone, as the file the builder saves and opens: every list of
/// the HUDs reads it, for the HUD's name.
pub const LAYOUT_FILE: &str = ".titan-hud.json";
pub const FONTS_FILE: &str = ".titan-hud-fonts.json";

/// The server's own limits (`TF2_HUD_LIMITS`).
const MAX_LAYOUT: usize = 256 * 1024;
const MAX_FONTS: usize = 4;
const MAX_FONT: usize = 1024 * 1024;
const MAX_NAME: usize = 48;
const MAX_FONTS_FILE: u64 = 6 * 1024 * 1024;

/// A font file the player added.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Font {
    /// Its id in the layout.
    pub id: String,
    pub name: String,
    /// Base64.
    pub data: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Design {
    /// The layout as the builder's own JSON text.
    pub layout: String,
    pub fonts: Vec<Font>,
}

fn name_in(layout: &str) -> Option<String> {
    let layout: serde_json::Value = serde_json::from_str(layout).ok()?;
    let name = layout.get("name")?.as_str()?.trim();
    let usable = !name.is_empty() && name.chars().count() <= MAX_NAME && !name.chars().any(char::is_control);
    usable.then(|| name.to_owned())
}

/// The HUD's name, once `layout` can be a layout at all; titan.tf and the
/// builder check the rest of it.
pub fn check_layout(layout: &str) -> AppResult<String> {
    if layout.len() > MAX_LAYOUT {
        return Err(AppError::invalid("This HUD has too many changes to build."));
    }
    name_in(layout).ok_or_else(|| AppError::invalid("Give your HUD a name first."))
}

fn decoded(font: &Font) -> AppResult<Vec<u8>> {
    let refuse = || AppError::invalid("One of your fonts can't be used. Upload it again under Look.");
    let id = !font.id.is_empty()
        && font.id.len() <= 64
        && font.id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'));
    if !id || font.data.len() > MAX_FONT.div_ceil(3) * 4 {
        return Err(refuse());
    }
    STANDARD.decode(&font.data).map_err(|_| refuse())
}

/// A file name that can't end the header it is written in.
fn header_name(name: &str) -> String {
    name.chars()
        .map(|c| if c.is_control() || matches!(c, '"' | '\\') { '_' } else { c })
        .collect()
}

/// A file, unless it is larger than it can be.
pub fn small(path: &Path, max: u64) -> Option<Vec<u8>> {
    let mut data = Vec::new();
    std::fs::File::open(path).ok()?.take(max + 1).read_to_end(&mut data).ok()?;
    (data.len() as u64 <= max).then_some(data)
}

fn layout_in(folder: &Path) -> Option<String> {
    String::from_utf8(small(&folder.join(LAYOUT_FILE), MAX_LAYOUT as u64)?).ok()
}

impl Design {
    /// The content type and body of `POST /api/hud/compile`: the layout
    /// alone, or a form with it and a file for each font.
    pub fn request(&self) -> AppResult<(String, Vec<u8>)> {
        check_layout(&self.layout)?;
        if self.fonts.is_empty() {
            return Ok(("application/json".to_owned(), self.layout.clone().into_bytes()));
        }
        if self.fonts.len() > MAX_FONTS {
            return Err(AppError::invalid("A HUD holds up to 4 of your own fonts."));
        }
        let boundary = format!("titan-{}", api::new_idempotency_key());
        let mut body = format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"layout\"\r\n\r\n{}\r\n",
            self.layout
        )
        .into_bytes();
        for font in &self.fonts {
            let head = format!(
                "--{boundary}\r\nContent-Disposition: form-data; name=\"font:{}\"; filename=\"{}\"\r\n\
                 Content-Type: application/octet-stream\r\n\r\n",
                font.id,
                header_name(&font.name)
            );
            body.extend_from_slice(head.as_bytes());
            body.extend_from_slice(&decoded(font)?);
            body.extend_from_slice(b"\r\n");
        }
        body.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
        Ok((format!("multipart/form-data; boundary={boundary}"), body))
    }

    /// Leaves the notes in the HUD's folder.
    pub fn write(&self, folder: &Path) -> AppResult<()> {
        std::fs::write(folder.join(LAYOUT_FILE), &self.layout)?;
        if !self.fonts.is_empty() {
            std::fs::write(folder.join(FONTS_FILE), serde_json::to_vec(&self.fonts)?)?;
        }
        Ok(())
    }

    /// The design in a HUD's folder. The files are the player's to change:
    /// the builder checks the layout, and asks for a font that is gone.
    pub fn read(folder: &Path) -> Option<Self> {
        let layout = layout_in(folder)?;
        check_layout(&layout).ok()?;
        let fonts = small(&folder.join(FONTS_FILE), MAX_FONTS_FILE)
            .and_then(|data| serde_json::from_slice(&data).ok())
            .unwrap_or_default();
        Some(Self { layout, fonts })
    }
}

/// What the player called the HUD in this folder, when it was made here.
/// `paths` are its files, lowercase.
pub fn made_name(folder: &Path, paths: &[String]) -> Option<String> {
    if !paths.iter().any(|path| path == LAYOUT_FILE) {
        return None;
    }
    name_in(&layout_in(folder)?)
}

/// Whether this file of a HUD is one of the notes. `path` is lowercase.
pub fn is_note(path: &str) -> bool {
    path == LAYOUT_FILE || path == FONTS_FILE
}
