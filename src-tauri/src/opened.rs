use serde::Serialize;
use std::{
    ffi::OsString,
    path::{Component, Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_fs::FsExt;

// Keep in sync with desktop/files.ts, tauri.conf.json and windows/hooks.nsh.
const EXTENSIONS: [&str; 5] = ["md", "markdown", "mdown", "mkd", "txt"];

/// Files handed over by the system that the webview has not collected yet.
/// Only the host adds to this list, so the webview cannot request a path.
#[derive(Default)]
pub struct Pending(Mutex<Vec<PathBuf>>);

#[derive(Serialize)]
pub struct OpenedFile {
    path: PathBuf,
    error: Option<String>,
}

pub fn from_args(args: impl IntoIterator<Item = OsString>, cwd: &Path) -> Vec<PathBuf> {
    args.into_iter()
        .skip(1)
        .filter(|arg| !arg.is_empty() && !arg.to_string_lossy().starts_with('-'))
        .map(|arg| cwd.join(arg))
        .collect()
}

pub fn receive(app: &AppHandle, paths: Vec<PathBuf>) {
    if paths.is_empty() {
        return;
    }
    app.state::<Pending>().0.lock().unwrap().extend(paths);
    // Before the webview starts listening, it collects the list on its own.
    let _ = app.emit("files-opened", ());
}

fn document(path: &Path) -> Result<PathBuf, String> {
    let supported = path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| EXTENSIONS.iter().any(|e| e.eq_ignore_ascii_case(ext)));
    if !supported {
        return Err(format!("Unsupported file type: {}", path.display()));
    }
    let resolved = crate::recents::checked_path(path, crate::recents::Kind::Files)?;
    // Keep the path as the user knows it, for example on a mapped drive. The
    // filesystem plugin rejects parent components, which Unix does not normalize.
    let path = std::path::absolute(path).map_err(|e| e.to_string())?;
    if path.components().any(|c| c == Component::ParentDir) {
        return Ok(resolved);
    }
    Ok(path)
}

#[tauri::command]
pub async fn take_opened_files(app: AppHandle) -> Result<Vec<OpenedFile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let paths = std::mem::take(&mut *app.state::<Pending>().0.lock().unwrap());
        paths
            .into_iter()
            .map(|path| {
                let granted = document(&path).and_then(|path| {
                    app.fs_scope()
                        .allow_file(&path)
                        .map_err(|e| e.to_string())?;
                    Ok(path)
                });
                match granted {
                    Ok(path) => OpenedFile { path, error: None },
                    Err(error) => OpenedFile {
                        path,
                        error: Some(error),
                    },
                }
            })
            .collect()
    })
    .await
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_files_from_arguments() {
        let cwd = std::env::temp_dir();
        let other = cwd.join("other").join("b c.md");
        let args = ["inkwell", "a.md", "--flag", ""].map(OsString::from);
        let args = args.into_iter().chain([other.clone().into_os_string()]);
        assert_eq!(from_args(args, &cwd), [cwd.join("a.md"), other]);
        assert!(from_args([OsString::from("inkwell")], &cwd).is_empty());
    }

    #[test]
    fn accepts_only_existing_text_documents() {
        let dir = tempfile::tempdir().unwrap();
        let file = |name: &str| {
            let path = dir.path().join(name);
            std::fs::write(&path, "text").unwrap();
            path
        };
        let note = file("Нотатка 1.MD");
        assert_eq!(document(&note).unwrap(), note);
        assert!(document(&file("image.png")).is_err());
        assert!(document(&dir.path().join("missing.md")).is_err());
        let folder = dir.path().join("folder.md");
        std::fs::create_dir(&folder).unwrap();
        assert!(document(&folder).is_err());
        let traversed = document(&folder.join("..").join("Нотатка 1.MD")).unwrap();
        assert!(traversed.components().all(|c| c != Component::ParentDir));
        assert!(traversed.is_file());
    }
}
