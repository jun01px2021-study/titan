//! A picture for a private group or a post (#2034), sent as the launcher's
//! signed-in account: `POST /api/media/uploads`, the website's own upload. The
//! page hands over the bytes; titan.tf reads the type from them and has the
//! last word on size and kind.

use std::time::Duration;

use reqwest::header::{ACCEPT, CONTENT_TYPE};
use tauri::ipc::{InvokeBody, Request};
use tauri::State;

use crate::api;
use crate::error::{AppError, AppResult};
use crate::site_api::{answer_of, SiteAnswer};
use crate::state::AppState;

const PATH: &str = "/api/media/uploads";
/// Above the largest picture titan.tf takes (8 MB).
const MAX_PICTURE: usize = 9 * 1024 * 1024;
/// A slow line needs longer than for text; the page gives up after as long.
const TIMEOUT: Duration = Duration::from_secs(180);

/// The website's form: the name of the try, then the picture.
fn form(boundary: &str, attempt: &str, picture: &[u8]) -> Vec<u8> {
    let mut body = format!(
        "--{boundary}\r\nContent-Disposition: form-data; name=\"attempt\"\r\n\r\n{attempt}\r\n\
         --{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"picture\"\r\n\
         Content-Type: application/octet-stream\r\n\r\n"
    )
    .into_bytes();
    body.extend_from_slice(picture);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    body
}

/// The key in header `name` of the call. Both are written into the request.
fn key_of(request: &Request<'_>, name: &str) -> AppResult<String> {
    request
        .headers()
        .get(name)
        .and_then(|value| value.to_str().ok())
        .filter(|key| api::is_idempotency_key(key))
        .map(str::to_owned)
        .ok_or_else(|| AppError::invalid("Something went wrong. Try again."))
}

#[tauri::command]
pub async fn site_upload(state: State<'_, AppState>, request: Request<'_>) -> AppResult<SiteAnswer> {
    let attempt = key_of(&request, "upload-attempt")?;
    let key = key_of(&request, "upload-key")?;
    let InvokeBody::Raw(picture) = request.body() else {
        return Err(AppError::invalid("This is not a picture."));
    };
    if picture.is_empty() || picture.len() > MAX_PICTURE {
        return Err(AppError::invalid("This picture is too large."));
    }
    let boundary = format!("titan-{}", api::new_idempotency_key());
    let body = form(&boundary, &attempt, picture);

    let origin = state.settings.read().await.site_origin();
    let request = state
        .http
        .post(format!("{origin}{PATH}"))
        .timeout(TIMEOUT)
        .header(ACCEPT, "application/json")
        .header("origin", crate::auth::DEEP_LINK_ORIGIN)
        .header(api::IDEMPOTENCY_HEADER, key)
        .header(CONTENT_TYPE, format!("multipart/form-data; boundary={boundary}"))
        .body(body);
    let request = api::authed(&state, &origin, request).await;
    let sent = async { Ok::<_, AppError>(request.send().await?) }.await;
    state.offline.note(&sent);
    answer_of(sent?).await
}

#[cfg(test)]
mod tests {
    use super::form;

    #[test]
    fn the_form_holds_the_try_and_the_picture() {
        let body = form("b", "try-1", &[0, 159, 146, 150]);
        let head = b"--b\r\nContent-Disposition: form-data; name=\"attempt\"\r\n\r\ntry-1\r\n--b\r\n";
        assert!(body.starts_with(head));
        assert!(body.ends_with(b"\r\n\r\n\x00\x9f\x92\x96\r\n--b--\r\n"));
    }
}
