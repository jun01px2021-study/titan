//! Idle mode's look at the running TF2, and its Stop, through Windows.

use windows_sys::Wdk::System::Threading::NtQueryInformationProcess;
use windows_sys::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_ACCESS_DENIED, HANDLE, HWND, INVALID_HANDLE_VALUE, LPARAM, UNICODE_STRING,
};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::Threading::{
    OpenProcess, TerminateProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE,
    PROCESS_TERMINATE,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowThreadProcessId, PostMessageW, WM_CLOSE,
};

use super::{is_tf2_exe, AppError, AppResult, Game, Look};

/// `WaitForSingleObject`: the process has exited.
const WAIT_OBJECT_0: u32 = 0;

/// A handle closed when dropped.
pub struct Owned(HANDLE);

impl Drop for Owned {
    fn drop(&mut self) {
        // SAFETY: the handle is ours and closed only here.
        unsafe { CloseHandle(self.0) };
    }
}

pub struct Process {
    id: u32,
    handle: Owned,
}

fn admin() -> AppError {
    AppError::invalid(
        "TF2 runs as administrator, so Windows doesn't let the launcher close it. Press Stop on TF2 in your Steam library.",
    )
}

/// The process ids of TF2's executables, from Windows' process list.
fn tf2_ids() -> Vec<u32> {
    // SAFETY: no pointers; a failed snapshot is checked below.
    let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) };
    if snapshot == INVALID_HANDLE_VALUE || snapshot.is_null() {
        return Vec::new();
    }
    let snapshot = Owned(snapshot);
    let mut entry = PROCESSENTRY32W {
        dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
        ..Default::default()
    };
    let mut ids = Vec::new();
    // SAFETY: `entry` is ours, its size is set, and it outlives each call.
    let mut more = unsafe { Process32FirstW(snapshot.0, &mut entry) } != 0;
    while more {
        let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
        if is_tf2_exe(&String::from_utf16_lossy(&entry.szExeFile[..len])) {
            ids.push(entry.th32ProcessID);
        }
        // SAFETY: as above.
        more = unsafe { Process32NextW(snapshot.0, &mut entry) } != 0;
    }
    ids
}

/// `ProcessCommandLineInformation`: a `UNICODE_STRING` and its text.
const COMMAND_LINE: i32 = 60;
/// The longest command line Windows allows, with its header.
const LINE_BYTES: usize = 65_536 + 64;

/// The options TF2 was started with, as Windows keeps them for every
/// process (what Task Manager shows under "Command line"). It asks for the
/// least access there is, which can't read the game's memory.
pub fn look() -> Look {
    let ids = tf2_ids();
    if ids.is_empty() {
        return Look::NotYet;
    }
    ids.into_iter().find_map(command_line).map_or(Look::Unknown, Look::Line)
}

fn command_line(id: u32) -> Option<String> {
    // SAFETY: no pointers; a null handle is checked below.
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, id) };
    if handle.is_null() {
        return None;
    }
    let handle = Owned(handle);
    // u64s, so that the header at the start is aligned.
    let mut answer = vec![0u64; LINE_BYTES.div_ceil(8)];
    let mut used = 0u32;
    // SAFETY: `answer` is ours, its size in bytes is passed along, and
    // both pointers outlive the call.
    let status = unsafe {
        NtQueryInformationProcess(
            handle.0,
            COMMAND_LINE,
            answer.as_mut_ptr().cast(),
            (answer.len() * 8) as u32,
            &mut used,
        )
    };
    if status < 0 {
        return None;
    }
    // SAFETY: on success the buffer starts with a UNICODE_STRING whose
    // text lies in the same buffer, `Length` bytes long; `answer` lives
    // until the text is copied.
    let text = unsafe {
        let header = &*answer.as_ptr().cast::<UNICODE_STRING>();
        if header.Buffer.is_null() {
            return None;
        }
        std::slice::from_raw_parts(header.Buffer, usize::from(header.Length) / 2)
    };
    Some(String::from_utf16_lossy(text))
}

#[cfg(test)]
#[test]
fn windows_tells_a_process_its_own_command_line() {
    let line = command_line(std::process::id()).expect("our own command line");
    let program = std::env::current_exe().expect("exe");
    let name = program.file_stem().expect("name").to_string_lossy().into_owned();
    assert!(line.contains(&name), "{line}");
}

/// The top-level windows of one process, gathered by [`each_window`].
struct Search {
    id: u32,
    found: Vec<HWND>,
}

unsafe extern "system" fn each_window(window: HWND, data: LPARAM) -> windows_sys::core::BOOL {
    // SAFETY: `data` is the `Search` that `ask_to_close` passes, alive
    // for the whole `EnumWindows` call.
    let wanted = unsafe { &mut *(data as *mut Search) };
    let mut id = 0u32;
    // SAFETY: `id` is ours.
    unsafe { GetWindowThreadProcessId(window, &mut id) };
    if id == wanted.id {
        wanted.found.push(window);
    }
    1
}

/// The real game, through Windows.
pub struct WindowsGame;

impl Game for WindowsGame {
    type Process = Process;

    fn find(&mut self) -> AppResult<Vec<Process>> {
        let mut processes = Vec::new();
        for id in tf2_ids() {
            // SAFETY: no pointers; a null handle is checked below.
            let handle = unsafe { OpenProcess(PROCESS_TERMINATE | PROCESS_SYNCHRONIZE, 0, id) };
            if handle.is_null() {
                // SAFETY: reads this thread's last error.
                if unsafe { GetLastError() } == ERROR_ACCESS_DENIED {
                    return Err(admin());
                }
                // It exited between the two looks.
                continue;
            }
            processes.push(Process { id, handle: Owned(handle) });
        }
        Ok(processes)
    }

    fn ask_to_close(&mut self, process: &Process) -> usize {
        let mut search = Search { id: process.id, found: Vec::new() };
        // SAFETY: the callback uses `search` only during this call.
        unsafe { EnumWindows(Some(each_window), &mut search as *mut Search as LPARAM) };
        search
            .found
            .iter()
            // SAFETY: posts a message without pointers; a window gone by
            // now only makes the call fail.
            .filter(|&&window| unsafe { PostMessageW(window, WM_CLOSE, 0, 0) } != 0)
            .count()
    }

    fn exits_within(&mut self, process: &Process, ms: u32) -> bool {
        // SAFETY: the handle is open and has SYNCHRONIZE access.
        unsafe { WaitForSingleObject(process.handle.0, ms) == WAIT_OBJECT_0 }
    }

    fn end(&mut self, process: &Process) -> AppResult<()> {
        // SAFETY: the handle is open with PROCESS_TERMINATE access.
        if unsafe { TerminateProcess(process.handle.0, 1) } != 0 || self.exits_within(process, 0) {
            return Ok(());
        }
        // SAFETY: reads this thread's last error.
        let code = unsafe { GetLastError() };
        log::warn!("idle mode: couldn't end TF2: error {code}");
        Err(AppError::invalid("Couldn't stop TF2. Press Stop on TF2 in your Steam library."))
    }
}
