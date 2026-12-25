#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod pdf;
mod vault;

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};
use vault::{Listing, NoteFile, Saved, Store, Vault};

type Res<T> = Result<T, String>;
// One lock for every file operation: a rename touches many notes at once.
type Vaults<'a> = State<'a, Mutex<Store>>;

/// Let the page display only the image attachments we listed, never whole directories.
fn allow_images(app: &AppHandle, vaults: &[Vault], listing: &Listing) {
    for attachment in &listing.attachments {
        if let Some(vault) = vaults.iter().find(|v| v.id == attachment.vault_id) {
            let _ = app.asset_protocol_scope().allow_file(vault.dir.join(&attachment.path));
        }
    }
}

#[tauri::command(async)]
fn list_vaults(store: Vaults) -> Res<Vec<Vault>> {
    store.lock().unwrap().vaults()
}

#[tauri::command(async)]
fn list_notes(app: AppHandle, store: Vaults) -> Res<Listing> {
    let store = store.lock().unwrap();
    let listing = store.list()?;
    allow_images(&app, &store.vaults()?, &listing);
    Ok(listing)
}

#[tauri::command(async)]
fn create_vault(store: Vaults, name: String, description: String) -> Res<Vault> {
    store.lock().unwrap().create_vault(&name, &description)
}

#[tauri::command(async)]
fn open_vault(store: Vaults, dir: String, name: String, description: String) -> Res<Vault> {
    store.lock().unwrap().open_vault(&dir, &name, &description)
}

#[tauri::command(async)]
fn rename_vault(store: Vaults, id: String, name: String) -> Res<Vault> {
    store.lock().unwrap().rename_vault(&id, &name)
}

#[tauri::command(async)]
fn close_vault(store: Vaults, id: String) -> Res<()> {
    store.lock().unwrap().close_vault(&id)
}

#[tauri::command(async)]
fn obsidian_vaults(store: Vaults) -> Vec<PathBuf> {
    let store = store.lock().unwrap();
    let paths = store.obsidian_vaults();
    for path in &paths { store.approve(path); }
    paths
}

#[tauri::command(async)]
fn create_note(store: Vaults, vault_id: String, title: String, content: String) -> Res<NoteFile> {
    store.lock().unwrap().create(&vault_id, &title, &content)
}

#[tauri::command(async)]
fn save_note(store: Vaults, vault_id: String, path: String, content: String, rev: String) -> Res<Saved> {
    store.lock().unwrap().save(&vault_id, &path, &content, &rev)
}

#[tauri::command(async)]
fn rename_note(store: Vaults, vault_id: String, path: String, title: String) -> Res<NoteFile> {
    store.lock().unwrap().rename(&vault_id, &path, &title)
}

#[tauri::command(async)]
fn trash_note(store: Vaults, vault_id: String, path: String) -> Res<()> {
    store.lock().unwrap().trash(&vault_id, &path)
}

#[tauri::command(async)]
fn reveal(store: Vaults, vault_id: String, path: Option<String>) -> Res<()> {
    let path = store.lock().unwrap().full_path(&vault_id, path.as_deref())?;
    Command::new("open").arg("-R").arg(path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn open_url(url: String) -> Res<()> {
    if !["https://", "http://", "mailto:"].iter().any(|scheme| url.starts_with(scheme)) {
        return Err(format!("Zine only opens web and mail links, not {url}"));
    }
    Command::new("open").arg(url).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// The name on this Mac's user account, for the greeting.
#[tauri::command(async)]
fn full_name() -> String {
    let name = Command::new("id").arg("-F").output().map(|o| o.stdout).unwrap_or_default();
    String::from_utf8_lossy(&name).trim().into()
}

#[tauri::command(async)]
fn pick_folder(window: WebviewWindow, store: Vaults) -> Option<String> {
    let picked = window.dialog().file().set_parent(&window).blocking_pick_folder()?;
    let path = picked.into_path().ok()?;
    store.lock().unwrap().approve(&path);
    Some(path.to_string_lossy().into_owned())
}

#[tauri::command(async)]
fn confirm(window: WebviewWindow, title: String, message: String, action: String) -> bool {
    #[cfg(debug_assertions)]
    if std::env::var("ZT").is_ok() { return true; }
    #[cfg(not(debug_assertions))]
    let _ = (&title, &message, &action);
    window
        .dialog()
        .message(message)
        .title(title)
        .buttons(MessageDialogButtons::OkCancelCustom(action, "Cancel".into()))
        .parent(&window)
        .blocking_show()
}

fn save_as(window: &WebviewWindow, name: &str) -> Res<Option<PathBuf>> {
    // Note titles can contain path separators; only ever use a single filename.
    let name = Path::new(name).file_name().and_then(|s| s.to_str()).unwrap_or("export");
    #[cfg(debug_assertions)]
    if let Ok(d) = std::env::var("ZT") { return Ok(Some(PathBuf::from(d).join(name))); }
    let mut dialog = window.dialog().file().set_parent(window).set_file_name(name);
    if let Ok(downloads) = window.path().download_dir() {
        dialog = dialog.set_directory(downloads);
    }
    let picked = dialog.blocking_save_file();
    picked.map(|p| p.into_path().map_err(|e| e.to_string())).transpose()
}

#[tauri::command(async)]
fn export_file(window: WebviewWindow, name: String, data: Vec<u8>) -> Res<Option<String>> {
    let Some(path) = save_as(&window, &name)? else { return Ok(None) };
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command(async)]
fn export_pdf(window: WebviewWindow, name: String, letter: bool) -> Res<Option<String>> {
    let Some(path) = save_as(&window, &name)? else { return Ok(None) };
    pdf::write(&window, &path, letter)?;
    Ok(Some(path.display().to_string()))
}

#[tauri::command]
fn print(window: WebviewWindow) -> Res<()> {
    window.print().map_err(|e| e.to_string())
}

/// The stock menu quits without closing the window, which would skip the last
/// save. Here Quit closes the window, and the page saves before it goes.
fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let app_menu = Submenu::with_items(
        app,
        "Zine",
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "settings", "Settings…", true, Some("CmdOrCtrl+,"))?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "Quit Zine", true, Some("CmdOrCtrl+Q"))?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    let window = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
            &PredefinedMenuItem::fullscreen(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;
    Menu::with_items(app, &[&app_menu, &edit, &window])
}

fn main() {
    tauri::Builder::default()
        // Two copies on the same vault would fight over the same files.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .menu(menu)
        .on_menu_event(|app, event| {
            let Some(window) = app.get_webview_window("main") else { return };
            if event.id() == "quit" {
                let _ = window.close();
            } else if event.id() == "settings" {
                let _ = window.eval("window.dispatchEvent(new Event('zine-settings'))");
            }
        })
        .setup(|app| {
            let store = Store::new(app.path().app_data_dir()?, app.path().home_dir()?);
            app.manage(Mutex::new(store));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_vaults,
            list_notes,
            create_vault,
            open_vault,
            rename_vault,
            close_vault,
            obsidian_vaults,
            create_note,
            save_note,
            rename_note,
            trash_note,
            reveal,
            open_url,
            full_name,
            pick_folder,
            confirm,
            export_file,
            export_pdf,
            print
        ])
        .run(tauri::generate_context!())
        .expect("could not start Zine");
}
