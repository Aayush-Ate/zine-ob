//! Vaults are ordinary folders of Markdown files. This module only moves bytes:
//! it never parses or rewrites a note's front matter.

use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::collections::HashSet;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::fs;
use std::hash::{Hash, Hasher};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

type Res<T> = Result<T, String>;

const IMAGES: [&str; 8] = ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp"];

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Vault {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub created_ms: u64,
    pub dir: PathBuf,
}

#[derive(Serialize, Deserialize, Default)]
struct Registry {
    vaults: Vec<Vault>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct NoteFile {
    pub vault_id: String,
    pub path: String,
    pub content: String,
    pub created_ms: u64,
    pub updated_ms: u64,
    /// Hash of the content on disk; a save must quote it back.
    pub rev: String,
}

#[derive(Serialize)]
pub struct Listing {
    pub files: Vec<NoteFile>,
    pub attachments: Vec<Attachment>,
    /// Vaults or notes that could not be read, so the UI can say so.
    pub problems: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    pub vault_id: String,
    pub path: String,
}

#[derive(Serialize)]
pub struct Saved {
    pub file: NoteFile,
    /// Set when the file changed on disk first: where the caller's text went.
    pub conflict: Option<String>,
}

pub struct Store {
    /// Where the vault registry lives (app data).
    pub config: PathBuf,
    pub home: PathBuf,
    /// Folders the user chose in a native picker or that we discovered in Obsidian.
    approved: Mutex<HashSet<PathBuf>>,
}

static TMP_SEQ: AtomicU64 = AtomicU64::new(0);

fn err(context: &str, path: &Path, e: std::io::Error) -> String {
    format!("{context} {}: {e}", path.display())
}

fn millis(t: std::io::Result<SystemTime>) -> u64 {
    t.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64)
}

fn now() -> u64 {
    millis(Ok(SystemTime::now()))
}

fn rev(content: &str) -> String {
    let mut h = DefaultHasher::new();
    content.hash(&mut h);
    format!("{:016x}", h.finish())
}

/// A title as a file name that Finder and Obsidian both accept.
fn file_stem(title: &str) -> String {
    let clean: String = title
        .chars()
        .map(|c| if c.is_control() || r#"/\:*?"<>|#^[]"#.contains(c) { '-' } else { c })
        .take(120)
        .collect();
    let clean = clean.trim().trim_start_matches('.').trim();
    if clean.is_empty() { "Untitled".into() } else { clean.into() }
}

/// `dir/stem.md`, or `dir/stem 2.md` and so on when that is taken.
fn free_path(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let name = |n: u32| {
        let suffix = if n == 1 { String::new() } else { format!(" {n}") };
        dir.join(format!("{stem}{suffix}{ext}"))
    };
    (1..).map(name).find(|p| p.symlink_metadata().is_err()).unwrap()
}

/// Replace a file in one step, so a crash or a full disk cannot truncate it.
fn replace(path: &Path, content: &str) -> Res<()> {
    let tmp = path.with_file_name(format!(
        ".{}.{}.{}.zine-tmp",
        path.file_name().unwrap_or_default().to_string_lossy(),
        std::process::id(),
        TMP_SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    let write = || -> std::io::Result<()> {
        let mut f = fs::OpenOptions::new().write(true).create_new(true).open(&tmp)?;
        let times = match fs::metadata(path) {
            Ok(meta) => {
                f.set_permissions(meta.permissions())?;
                Some(meta)
            }
            Err(_) => None,
        };
        f.write_all(content.as_bytes())?;
        #[cfg(target_os = "macos")]
        if let Some(created) = times.and_then(|m| m.created().ok()) {
            use std::os::darwin::fs::FileTimesExt;
            f.set_times(fs::FileTimes::new().set_created(created).set_modified(SystemTime::now()))?;
        }
        f.sync_all()?;
        fs::rename(&tmp, path)
    };
    write().map_err(|e| {
        let _ = fs::remove_file(&tmp);
        err("Could not write", path, e)
    })
}

/// Point `[[old]]`, `[[old|alias]]`, `[[old#h]]` and `[[dir/old]]` at `new`.
fn relink(text: &str, old: &str, new: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find("[[") {
        out.push_str(&rest[..start + 2]);
        rest = &rest[start + 2..];
        let end = rest.find([']', '|', '#', '^', '\\', '\n']).unwrap_or(rest.len());
        let target = &rest[..end];
        let (dir, name) = target.rsplit_once('/').map_or(("", target), |(d, n)| (d, n));
        if name.trim().trim_end_matches(".md").to_lowercase() == old.to_lowercase() {
            if !dir.is_empty() {
                out.push_str(dir);
                out.push('/');
            }
            out.push_str(new);
        } else {
            out.push_str(target);
        }
        rest = &rest[end..];
    }
    out.push_str(rest);
    out
}

fn read_note(vault: &Vault, rel: &str) -> Res<NoteFile> {
    let path = note_path(vault, rel)?;
    let content = fs::read_to_string(&path).map_err(|e| err("Could not read", &path, e))?;
    let meta = fs::metadata(&path).map_err(|e| err("Could not read", &path, e))?;
    Ok(NoteFile {
        vault_id: vault.id.clone(),
        path: rel.into(),
        rev: rev(&content),
        content,
        created_ms: millis(meta.created()),
        updated_ms: millis(meta.modified()),
    })
}

/// Resolve a note path sent by the UI, refusing anything outside the vault.
fn note_path(vault: &Vault, rel: &str) -> Res<PathBuf> {
    let p = Path::new(rel);
    let plain = p.components().all(|c| matches!(c, Component::Normal(_)));
    if !plain || p.extension().map_or(true, |e| !e.eq_ignore_ascii_case("md")) {
        return Err(format!("Not a note path: {rel}"));
    }
    let full = vault.dir.join(p);
    let root = fs::canonicalize(&vault.dir).map_err(|e| err("Could not read", &vault.dir, e))?;
    // A symlink as the final component can point outside the vault even when its parent is inside.
    if fs::symlink_metadata(&full).map(|m| m.file_type().is_symlink()).unwrap_or(false) {
        return Err(format!("Not a note path: {rel}"));
    }
    let target = if full.exists() {
        fs::canonicalize(&full).map_err(|e| err("Could not read", &full, e))?
    } else {
        let parent = full.parent().ok_or_else(|| format!("Not a note path: {rel}"))?;
        let parent = fs::canonicalize(parent).map_err(|e| err("Could not read", parent, e))?;
        parent.join(full.file_name().unwrap_or_default())
    };
    if !target.starts_with(&root) {
        return Err(format!("Outside the vault: {rel}"));
    }
    Ok(full)
}

fn relative(vault: &Vault, path: &Path) -> String {
    path.strip_prefix(&vault.dir).unwrap_or(path).to_string_lossy().into_owned()
}

fn walk(vault: &Vault, dir: &Path, out: &mut Listing) {
    let entries = match fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) => return out.problems.push(err("Could not open", dir, e)),
    };
    for entry in entries.flatten() {
        let (path, name) = (entry.path(), entry.file_name().to_string_lossy().into_owned());
        // `file_type` does not follow symlinks, so a link cannot lead outside or loop.
        let Ok(kind) = entry.file_type() else { continue };
        if name.starts_with('.') || name == "node_modules" {
            continue;
        }
        if kind.is_dir() {
            walk(vault, &path, out);
        } else if kind.is_file() {
            let ext = path.extension().unwrap_or_default().to_string_lossy().to_lowercase();
            if ext == "md" && !name.ends_with(".excalidraw.md") {
                match read_note(vault, &relative(vault, &path)) {
                    Ok(file) => out.files.push(file),
                    Err(e) => out.problems.push(e),
                }
            } else if IMAGES.contains(&ext.as_str()) {
                out.attachments.push(Attachment { vault_id: vault.id.clone(), path: relative(vault, &path) });
            }
        }
    }
}

impl Store {
    pub fn new(config: PathBuf, home: PathBuf) -> Self {
        Self { config, home, approved: Mutex::new(HashSet::new()) }
    }

    fn registry_path(&self) -> PathBuf {
        self.config.join("vaults.json")
    }

    pub fn vaults(&self) -> Res<Vec<Vault>> {
        let path = self.registry_path();
        if !path.exists() {
            return self.first_run();
        }
        let raw = fs::read_to_string(&path).map_err(|e| err("Could not read", &path, e))?;
        let registry: Registry = serde_json::from_str(&raw)
            .map_err(|e| format!("The vault list {} is damaged: {e}", path.display()))?;
        Ok(registry.vaults)
    }

    fn write(&self, vaults: Vec<Vault>) -> Res<()> {
        fs::create_dir_all(&self.config).map_err(|e| err("Could not create", &self.config, e))?;
        let json = serde_json::to_string_pretty(&Registry { vaults }).map_err(|e| e.to_string())?;
        replace(&self.registry_path(), &json)
    }

    fn vault(&self, id: &str) -> Res<Vault> {
        self.vaults()?.into_iter().find(|v| v.id == id).ok_or(format!("Vault not found: {id}"))
    }

    fn new_dir(&self, name: &str) -> Res<PathBuf> {
        let dir = free_path(&self.home.join("Zine"), &file_stem(name), "");
        fs::create_dir_all(&dir).map_err(|e| err("Could not create", &dir, e))?;
        Ok(dir)
    }

    /// Start with a copy of the notes from the old Electron app, or an empty vault.
    fn first_run(&self) -> Res<Vec<Vault>> {
        #[derive(Deserialize)]
        struct Old {
            vaults: Vec<OldVault>,
        }
        #[derive(Deserialize)]
        struct OldVault {
            id: String,
            name: String,
        }
        let store = self.home.join("Library/Application Support/zine_ob/vault-store");
        let old: Vec<OldVault> = fs::read_to_string(store.join("vaults.json"))
            .ok()
            .and_then(|raw| serde_json::from_str::<Old>(&raw).ok())
            .map_or(vec![], |o| o.vaults);

        let mut vaults = vec![];
        for item in old {
            if !Path::new(&item.id).components().all(|c| matches!(c, Component::Normal(_))) {
                continue;
            }
            let notes: Vec<PathBuf> = fs::read_dir(store.join(&item.id))
                .map(|d| d.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|e| e == "md")).collect())
                .unwrap_or_default();
            if notes.is_empty() {
                continue;
            }
            let dir = self.new_dir(&item.name)?;
            for note in notes {
                let to = dir.join(note.file_name().unwrap_or_default());
                fs::copy(&note, &to).map_err(|e| err("Could not copy", &note, e))?;
            }
            vaults.push(self.entry(&vaults, &item.name, "Copied from the earlier zine-ob app.", dir));
        }
        if vaults.is_empty() {
            let dir = self.new_dir("Local Vault")?;
            vaults.push(self.entry(&vaults, "Local Vault", "", dir));
        }
        self.write(vaults.clone())?;
        Ok(vaults)
    }

    fn entry(&self, taken: &[Vault], name: &str, description: &str, dir: PathBuf) -> Vault {
        let slug: String = name
            .to_lowercase()
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
            .collect();
        let id = (1..)
            .map(|n| if n == 1 { slug.clone() } else { format!("{slug}-{n}") })
            .find(|id| !taken.iter().any(|v| &v.id == id))
            .unwrap();
        Vault { id, name: name.into(), description: description.into(), created_ms: now(), dir }
    }

    pub fn create_vault(&self, name: &str, description: &str) -> Res<Vault> {
        let mut vaults = self.vaults()?;
        let vault = self.entry(&vaults, name.trim(), description, self.new_dir(name)?);
        vaults.push(vault.clone());
        self.write(vaults)?;
        Ok(vault)
    }

    /// Remember a folder the user picked natively or we discovered in Obsidian.
    pub fn approve(&self, dir: &Path) {
        if let Ok(dir) = fs::canonicalize(dir) {
            let home = fs::canonicalize(&self.home).unwrap_or(self.home.clone());
            if dir.is_dir() && !home.starts_with(&dir) {
                self.approved.lock().unwrap().insert(dir);
            }
        }
    }

    /// Open a folder in place. Only folders approved by a native picker are accepted.
    pub fn open_vault(&self, dir: &str, name: &str, description: &str) -> Res<Vault> {
        let path = Path::new(dir);
        let dir = fs::canonicalize(path).map_err(|e| err("Could not open", path, e))?;
        let home = fs::canonicalize(&self.home).unwrap_or(self.home.clone());
        if !dir.is_dir() || home.starts_with(&dir) {
            return Err("Choose a folder of notes, not your whole home folder or disk.".into());
        }
        let mut vaults = self.vaults()?;
        if let Some(known) = vaults.iter().find(|v| v.dir == dir) {
            self.approved.lock().unwrap().remove(&dir);
            return Ok(known.clone());
        }
        if !self.approved.lock().unwrap().remove(&dir) {
            return Err("Choose this folder with the native folder picker first.".into());
        }
        // Never open a hidden folder under the home directory (e.g. ~/.ssh).
        if let Ok(relative) = dir.strip_prefix(&home) {
            if relative.components().next().and_then(|c| c.as_os_str().to_str())
                .map_or(false, |first| first.starts_with('.')) {
                return Err("Hidden folders cannot be opened as vaults.".into());
            }
        }
        let fallback = dir.file_name().unwrap_or_default().to_string_lossy().into_owned();
        let name = if name.trim().is_empty() { fallback } else { name.trim().into() };
        let vault = self.entry(&vaults, &name, description, dir);
        vaults.push(vault.clone());
        self.write(vaults)?;
        Ok(vault)
    }

    pub fn rename_vault(&self, id: &str, name: &str) -> Res<Vault> {
        let mut vaults = self.vaults()?;
        let vault = vaults.iter_mut().find(|v| v.id == id).ok_or(format!("Vault not found: {id}"))?;
        vault.name = name.trim().into();
        let renamed = vault.clone();
        self.write(vaults)?;
        Ok(renamed)
    }

    /// Forget a vault. Its folder and notes stay on disk.
    pub fn close_vault(&self, id: &str) -> Res<()> {
        let mut vaults = self.vaults()?;
        vaults.retain(|v| v.id != id);
        self.write(vaults)
    }

    pub fn list(&self) -> Res<Listing> {
        let mut out = Listing { files: vec![], attachments: vec![], problems: vec![] };
        for vault in self.vaults()? {
            walk(&vault, &vault.dir, &mut out);
        }
        Ok(out)
    }

    pub fn create(&self, vault_id: &str, title: &str, content: &str) -> Res<NoteFile> {
        let vault = self.vault(vault_id)?;
        let path = free_path(&vault.dir, &file_stem(title), ".md");
        fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .and_then(|mut f| f.write_all(content.as_bytes()))
            .map_err(|e| err("Could not create", &path, e))?;
        read_note(&vault, &relative(&vault, &path))
    }

    /// Write a note if the file still matches `base`. If another app changed it
    /// first, that version stays and the caller's text goes to a conflict copy.
    pub fn save(&self, vault_id: &str, rel: &str, content: &str, base: &str) -> Res<Saved> {
        let vault = self.vault(vault_id)?;
        let path = note_path(&vault, rel)?;
        if path.exists() {
            let disk = read_note(&vault, rel)?;
            if disk.content == content {
                return Ok(Saved { file: disk, conflict: None });
            }
            if disk.rev != base {
                let stem = path.file_stem().unwrap_or_default().to_string_lossy();
                let copy = free_path(path.parent().unwrap(), &format!("{stem} (conflict copy)"), ".md");
                replace(&copy, content)?;
                return Ok(Saved { file: disk, conflict: Some(relative(&vault, &copy)) });
            }
        } else if let Some(parent) = path.parent() {
            // Moved or deleted elsewhere while being edited: keep the text.
            fs::create_dir_all(parent).map_err(|e| err("Could not create", parent, e))?;
        }
        replace(&path, content)?;
        Ok(Saved { file: read_note(&vault, rel)?, conflict: None })
    }

    /// Rename a note and, as Obsidian does, the `[[links]]` that point to it.
    pub fn rename(&self, vault_id: &str, rel: &str, title: &str) -> Res<NoteFile> {
        let vault = self.vault(vault_id)?;
        let from = note_path(&vault, rel)?;
        let old = from.file_stem().unwrap_or_default().to_string_lossy().into_owned();
        let new = file_stem(title);
        if old == new {
            return read_note(&vault, rel);
        }
        let to = from.with_file_name(format!("{new}.md"));
        // On a case-insensitive disk "note" already "exists" when renaming to "Note".
        if to.symlink_metadata().is_ok() && old.to_lowercase() != new.to_lowercase() {
            return Err(format!("A note called \"{new}\" already exists here."));
        }
        let mut all = Listing { files: vec![], attachments: vec![], problems: vec![] };
        walk(&vault, &vault.dir, &mut all);
        fs::rename(&from, &to).map_err(|e| err("Could not rename", &from, e))?;

        // With two notes of the same name, a link could mean either: leave links alone.
        let stem = |f: &NoteFile| Path::new(&f.path).file_stem().unwrap_or_default().to_string_lossy().to_lowercase();
        if all.files.iter().filter(|f| stem(f) == old.to_lowercase()).count() == 1 {
            for file in &all.files {
                let path = if file.path == rel { to.clone() } else { vault.dir.join(&file.path) };
                let linked = relink(&file.content, &old, &new);
                if linked != file.content {
                    replace(&path, &linked)?;
                }
            }
        }
        read_note(&vault, &relative(&vault, &to))
    }

    /// Move a note to the vault's `.trash` folder, where Obsidian puts them too.
    pub fn trash(&self, vault_id: &str, rel: &str) -> Res<()> {
        let vault = self.vault(vault_id)?;
        let path = note_path(&vault, rel)?;
        let bin = vault.dir.join(".trash");
        fs::create_dir_all(&bin).map_err(|e| err("Could not create", &bin, e))?;
        let stem = path.file_stem().unwrap_or_default().to_string_lossy();
        fs::rename(&path, free_path(&bin, &stem, ".md")).map_err(|e| err("Could not delete", &path, e))
    }

    pub fn full_path(&self, vault_id: &str, rel: Option<&str>) -> Res<PathBuf> {
        let vault = self.vault(vault_id)?;
        rel.map_or(Ok(vault.dir.clone()), |rel| note_path(&vault, rel))
    }

    /// Folders Obsidian already has open, offered as one-click vaults.
    pub fn obsidian_vaults(&self) -> Vec<PathBuf> {
        let list = self.home.join("Library/Application Support/obsidian/obsidian.json");
        let json = fs::read_to_string(list).ok().and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok());
        json.as_ref()
            .and_then(|j| j["vaults"].as_object())
            .map(|v| v.values().filter_map(|v| v["path"].as_str().map(PathBuf::from)).filter(|p| p.is_dir()).collect())
            .unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(name: &str) -> Store {
        let home = std::env::temp_dir().join(format!("zine-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&home);
        fs::create_dir_all(&home).unwrap();
        Store { config: home.join("config"), home, approved: Mutex::new(HashSet::new()) }
    }

    fn vault_with(s: &Store, files: &[(&str, &str)]) -> Vault {
        let dir = s.home.join("notes");
        for (path, content) in files {
            let path = dir.join(path);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, content).unwrap();
        }
        s.approve(&dir);
        s.open_vault(dir.to_str().unwrap(), "", "").unwrap()
    }

    const YAML: &str = "---\ntags:\n  - a\naliases: [x, 'y']  # keep\n---\n";

    #[test]
    fn listing_and_saving_an_untouched_note_changes_nothing() {
        let s = store("noop");
        let v = vault_with(&s, &[("a.md", YAML), ("sub/b.md", "b"), (".hidden/c.md", "c"), ("i.PNG", "")]);
        let list = s.list().unwrap();
        let mut paths: Vec<_> = list.files.iter().filter(|f| f.vault_id == v.id).map(|f| &*f.path).collect();
        paths.sort();
        assert_eq!(paths, ["a.md", "sub/b.md"]);
        assert_eq!(list.attachments.len(), 1);
        let before = fs::metadata(v.dir.join("a.md")).unwrap().modified().unwrap();
        assert!(s.save(&v.id, "a.md", YAML, "whatever").unwrap().conflict.is_none());
        assert_eq!(fs::metadata(v.dir.join("a.md")).unwrap().modified().unwrap(), before);
    }

    #[test]
    fn save_keeps_creation_date_and_leaves_no_temp_file() {
        let s = store("save");
        let v = vault_with(&s, &[("a.md", "one")]);
        let first = read_note(&v, "a.md").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        let saved = s.save(&v.id, "a.md", "two", &first.rev).unwrap();
        assert_eq!((saved.file.content.as_str(), saved.file.created_ms), ("two", first.created_ms));
        assert_eq!(fs::read_dir(&v.dir).unwrap().count(), 1);
    }

    #[test]
    fn a_change_made_elsewhere_wins_and_ours_is_kept_beside_it() {
        let s = store("conflict");
        let v = vault_with(&s, &[("a.md", "base")]);
        let base = read_note(&v, "a.md").unwrap().rev;
        fs::write(v.dir.join("a.md"), "from obsidian").unwrap();
        let saved = s.save(&v.id, "a.md", "from zine", &base).unwrap();
        assert_eq!(saved.file.content, "from obsidian");
        assert_eq!(fs::read_to_string(v.dir.join(saved.conflict.unwrap())).unwrap(), "from zine");
        assert_eq!(fs::read_to_string(v.dir.join("a.md")).unwrap(), "from obsidian");
    }

    #[test]
    fn rename_updates_links_but_never_overwrites() {
        let s = store("rename");
        let v = vault_with(&s, &[("Old.md", "me"), ("x.md", "[[Old]] [[old|o]] [[Older]] | [[d/Old\\|t]]"), ("Taken.md", "t")]);
        assert!(s.rename(&v.id, "Old.md", "Taken").is_err());
        assert_eq!(s.rename(&v.id, "Old.md", "New/1").unwrap().path, "New-1.md");
        assert_eq!(fs::read_to_string(v.dir.join("x.md")).unwrap(), "[[New-1]] [[New-1|o]] [[Older]] | [[d/New-1\\|t]]");
        assert_eq!(s.rename(&v.id, "New-1.md", "new-1").unwrap().path, "new-1.md");
    }

    #[test]
    fn rename_leaves_ambiguous_links_alone() {
        let s = store("ambiguous");
        let v = vault_with(&s, &[("a/N.md", ""), ("b/N.md", ""), ("x.md", "[[N]]")]);
        s.rename(&v.id, "a/N.md", "M").unwrap();
        assert_eq!(fs::read_to_string(v.dir.join("x.md")).unwrap(), "[[N]]");
    }

    #[test]
    fn delete_goes_to_trash_and_closing_a_vault_keeps_files() {
        let s = store("trash");
        let v = vault_with(&s, &[("a.md", "1"), ("sub/a.md", "2")]);
        s.trash(&v.id, "a.md").unwrap();
        s.trash(&v.id, "sub/a.md").unwrap();
        assert_eq!(fs::read_to_string(v.dir.join(".trash/a 2.md")).unwrap(), "2");
        s.close_vault(&v.id).unwrap();
        assert!(v.dir.join(".trash/a.md").exists());
    }

    #[test]
    fn paths_outside_the_vault_are_refused() {
        let s = store("escape");
        let v = vault_with(&s, &[("a.md", "")]);
        std::os::unix::fs::symlink(&s.home, v.dir.join("link")).unwrap();
        for bad in ["../x.md", "/etc/x.md", "a.txt", "link/x.md", ""] {
            assert!(s.save(&v.id, bad, "x", "").is_err(), "{bad}");
        }
        assert!(s.open_vault(s.home.to_str().unwrap(), "", "").is_err());
        assert!(s.open_vault("/", "", "").is_err());
    }

    #[test]
    fn symlinked_note_file_cannot_escape_the_vault() {
        let s = store("symlink");
        let v = vault_with(&s, &[("a.md", "hello")]);
        let secret = s.home.join("secret.md");
        fs::write(&secret, "private").unwrap();
        std::os::unix::fs::symlink(&secret, v.dir.join("leak.md")).unwrap();
        assert!(s.save(&v.id, "leak.md", "overwrite", "").is_err());
        assert!(s.full_path(&v.id, Some("leak.md")).is_err());
        assert_eq!(fs::read_to_string(&secret).unwrap(), "private");
    }

    #[test]
    fn an_unapproved_folder_cannot_be_opened_as_a_vault() {
        let s = store("approval");
        let dir = s.home.join("picked");
        fs::create_dir_all(&dir).unwrap();
        assert!(s.open_vault(dir.to_str().unwrap(), "", "").is_err());
        s.approve(&dir);
        assert_eq!(s.open_vault(dir.to_str().unwrap(), "", "").unwrap().dir, fs::canonicalize(&dir).unwrap());
    }

    #[test]
    fn first_run_copies_the_old_app_notes_once() {
        let s = store("migrate");
        let old = s.home.join("Library/Application Support/zine_ob/vault-store");
        fs::create_dir_all(old.join("v1")).unwrap();
        fs::write(old.join("v1/n.md"), "old").unwrap();
        fs::write(old.join("vaults.json"), r#"{"vaults":[{"id":"v1","name":"Mine"},{"id":"v2","name":"Empty"}]}"#).unwrap();
        assert_eq!(s.vaults().unwrap().len(), 1);
        assert_eq!(s.vaults().unwrap().len(), 1);
        assert_eq!(fs::read_to_string(s.home.join("Zine/Mine/n.md")).unwrap(), "old");
        assert!(old.join("v1/n.md").exists());
    }
}
