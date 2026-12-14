use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, UNIX_EPOCH};
use serde::{Deserialize, Serialize};
use tauri::{Emitter, Manager};

pub struct AppState {
    watched_dir: Mutex<Option<String>>,
}

#[derive(Serialize, Deserialize)]
pub struct FsEntry {
    name: String,
    path: String,
    is_dir: bool,
    is_symlink: bool,
    symlink_target: Option<String>,
    is_hidden: bool,
    size: u64,
    modified_ms: Option<u64>,
    file_type: String,
}

#[derive(Serialize, Deserialize)]
pub struct ListDirResult {
    resolved_path: String,
    entries: Vec<FsEntry>,
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Eq)]
pub struct ThunarPlace {
    category: String,
    name: String,
    path: String,
    icon: String,
    ejectable: bool,
}

#[derive(Serialize, Deserialize)]
pub struct PathStat {
    path: String,
    exists: bool,
    is_dir: bool,
    modified_ms: Option<u64>,
}

#[derive(Deserialize)]
struct LsblkOutput {
    blockdevices: Vec<LsblkDevice>,
}

#[derive(Deserialize)]
struct LsblkDevice {
    name: String,
    path: Option<String>,
    mountpoint: Option<String>,
    label: Option<String>,
    fstype: Option<String>,
    rm: Option<bool>,
    hotplug: Option<bool>,
    #[serde(rename = "type")]
    dev_type: Option<String>,
    children: Option<Vec<LsblkDevice>>,
}

fn system_time_to_ms(time: std::io::Result<std::time::SystemTime>) -> Option<u64> {
    time.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
}

fn describe_file_type(path: &Path, is_dir: bool, symlink_target: Option<&str>) -> String {
    if is_dir {
        return match symlink_target {
            Some(target) => format!("Folder (link to {})", target),
            None => "Folder".into(),
        };
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    let base = match ext.as_str() {
        "md" | "markdown" | "mdx" => "Markdown document",
        "txt" | "text" | "log" => "Plain text",
        "py" | "pyw" => "Python script",
        "ts" | "mts" | "cts" => "TypeScript file",
        "tsx" => "TypeScript JSX",
        "js" | "mjs" | "cjs" => "JavaScript file",
        "jsx" => "JavaScript JSX",
        "rs" => "Rust source",
        "c" | "h" => "C source",
        "cpp" | "cc" | "cxx" | "hpp" => "C++ source",
        "go" => "Go source",
        "java" => "Java source",
        "json" | "jsonc" => "JSON data",
        "yaml" | "yml" => "YAML config",
        "toml" => "TOML config",
        "ini" | "conf" | "cfg" | "env" => "Configuration file",
        "html" | "htm" => "HTML document",
        "css" | "scss" | "less" => "Stylesheet",
        "xml" => "XML document",
        "svg" => "SVG image",
        "sh" | "bash" | "zsh" | "fish" => "Shell script",
        "sql" => "SQL script",
        "gd" => "GDScript",
        "png" => "PNG image",
        "jpg" | "jpeg" => "JPEG image",
        "gif" => "GIF image",
        "webp" => "WebP image",
        "bmp" => "BMP image",
        "ico" => "Icon image",
        "xcf" => "GIMP image",
        "psd" => "Photoshop image",
        "mp3" => "MP3 audio",
        "wav" => "WAV audio",
        "ogg" => "OGG audio",
        "flac" => "FLAC audio",
        "m4a" | "aac" | "opus" => "Audio file",
        "mp4" | "mkv" | "webm" | "mov" | "avi" => "Video file",
        "blend" | "blend1" | "blend2" => "Blender 3D file",
        "glb" | "gltf" | "fbx" | "obj" | "stl" => "3D model",
        "pdf" => "PDF document",
        "doc" | "docx" | "odt" => "Document",
        "xls" | "xlsx" | "ods" | "csv" => "Spreadsheet",
        "zip" | "tar" | "gz" | "bz2" | "xz" | "7z" | "rar" => "Archive",
        "deb" | "rpm" | "appimage" => "Package",
        "desktop" => "Desktop entry",
        "" => "File",
        _ => "File",
    };

    match symlink_target {
        Some(target) => format!("{} (link to {})", base, target),
        None if base == "File" && !ext.is_empty() => format!("{} file", ext.to_ascii_uppercase()),
        None => base.into(),
    }
}

fn build_fs_entry(path_buf: &Path) -> Option<FsEntry> {
    let name = path_buf.file_name()?.to_string_lossy().into_owned();
    let sym_meta = fs::symlink_metadata(path_buf).ok();
    let is_symlink = sym_meta
        .as_ref()
        .map(|m| m.file_type().is_symlink())
        .unwrap_or(false);
    let symlink_target = if is_symlink {
        fs::read_link(path_buf)
            .ok()
            .map(|p| p.to_string_lossy().into_owned())
    } else {
        None
    };

    let target_meta = fs::metadata(path_buf).ok();
    let is_dir = target_meta
        .as_ref()
        .map(|m| m.is_dir())
        .unwrap_or_else(|| sym_meta.as_ref().map(|m| m.is_dir()).unwrap_or(false));
    let meta = target_meta.as_ref().or(sym_meta.as_ref());
    let size = meta.map(|m| m.len()).unwrap_or(0);
    let modified_ms = meta.and_then(|m| system_time_to_ms(m.modified()));
    let is_hidden = name.starts_with('.');
    let file_type = describe_file_type(path_buf, is_dir, symlink_target.as_deref());

    Some(FsEntry {
        name,
        path: path_buf.to_string_lossy().into_owned(),
        is_dir,
        is_symlink,
        symlink_target,
        is_hidden,
        size,
        modified_ms,
        file_type,
    })
}

fn sort_entries(entries: &mut Vec<FsEntry>) {
    entries.sort_by(|a, b| {
        if a.is_dir != b.is_dir {
            if a.is_dir {
                std::cmp::Ordering::Less
            } else {
                std::cmp::Ordering::Greater
            }
        } else {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        }
    });
}

fn read_directory_entries(dir: &Path) -> Result<Vec<FsEntry>, String> {
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    let mut result = Vec::new();
    for entry in entries.flatten() {
        if let Some(item) = build_fs_entry(&entry.path()) {
            result.push(item);
        }
    }
    sort_entries(&mut result);
    Ok(result)
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (
                (bytes[i + 1] as char).to_digit(16),
                (bytes[i + 2] as char).to_digit(16),
            ) {
                out.push(((h << 4) | l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn decode_xml_entities(input: &str) -> String {
    input
        .replace("&amp;", "&")
        .replace("&apos;", "'")
        .replace("&quot;", "\"")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
}

fn read_recent_entries() -> Vec<FsEntry> {
    let xbel_path = dirs::data_local_dir()
        .map(|d| d.join("recently-used.xbel"))
        .unwrap_or_else(|| {
            dirs::home_dir()
                .unwrap_or_default()
                .join(".local/share/recently-used.xbel")
        });

    let Ok(raw) = fs::read_to_string(xbel_path) else {
        return Vec::new();
    };

    let mut seen = HashSet::new();
    let mut items: Vec<(String, FsEntry)> = Vec::new();

    for line in raw.lines() {
        let Some(href_start) = line.find("href=\"file://") else {
            continue;
        };
        let rest = &line[href_start + "href=\"file://".len()..];
        let Some(href_end) = rest.find('"') else {
            continue;
        };
        let raw_path = &rest[..href_end];
        let decoded_path = percent_decode(&decode_xml_entities(raw_path));
        if !seen.insert(decoded_path.clone()) {
            continue;
        }

        let path_obj = Path::new(&decoded_path);
        if !path_obj.exists() {
            continue;
        }

        let modified_attr = line
            .find("modified=\"")
            .and_then(|idx| {
                let s = &line[idx + "modified=\"".len()..];
                s.find('"').map(|end| s[..end].to_string())
            })
            .unwrap_or_default();

        if let Some(entry) = build_fs_entry(path_obj) {
            items.push((modified_attr, entry));
        }
    }

    items.sort_by(|a, b| b.0.cmp(&a.0));
    items.into_iter().take(100).map(|(_, e)| e).collect()
}

fn gvfs_dir_path() -> Option<PathBuf> {
    std::env::var("XDG_RUNTIME_DIR")
        .ok()
        .map(|d| PathBuf::from(d).join("gvfs"))
        .filter(|p| p.exists())
}

fn is_gvfs_device_name(name: &str) -> bool {
    name.starts_with("mtp:") || name.starts_with("gphoto2:") || name.starts_with("afc:")
}

fn format_gvfs_device_name(raw: &str) -> String {
    if let Some(host_idx) = raw.find("host=") {
        let rest = &raw[host_idx + "host=".len()..];
        let host = rest.split(',').next().unwrap_or(rest);
        let decoded = percent_decode(host).replace('_', " ");
        if !decoded.trim().is_empty() {
            return decoded;
        }
    }
    raw.to_string()
}

fn collect_lsblk_devices(
    dev: &LsblkDevice,
    parent_removable: bool,
    places: &mut Vec<ThunarPlace>,
    seen_paths: &mut HashSet<String>,
) {
    let is_removable = parent_removable || dev.rm.unwrap_or(false) || dev.hotplug.unwrap_or(false);

    if let Some(children) = &dev.children {
        if !children.is_empty() {
            for child in children {
                collect_lsblk_devices(child, is_removable, places, seen_paths);
            }
            return;
        }
    }

    let dev_type = dev.dev_type.as_deref().unwrap_or("");
    let fstype = dev.fstype.as_deref().unwrap_or("");
    if fstype.is_empty() || fstype == "swap" {
        return;
    }

    if let Some(mp) = dev.mountpoint.as_deref() {
        if mp == "/" || mp == "/boot" || mp == "/boot/efi" || mp == "[SWAP]" {
            return;
        }
        let is_user_mount = is_removable
            || mp.starts_with("/media/")
            || mp.starts_with("/run/media/")
            || mp.starts_with("/mnt/")
            || mp.starts_with("/home/");
        if !is_user_mount {
            return;
        }
        if seen_paths.insert(mp.to_string()) {
            let fallback_name = Path::new(mp)
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| dev.name.clone());
            let name = dev
                .label
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .unwrap_or(fallback_name);

            let ejectable = is_removable || mp.starts_with("/media/") || mp.starts_with("/run/media/");
            places.push(ThunarPlace {
                category: "Devices".into(),
                name,
                path: mp.to_string(),
                icon: if is_removable { "usb".into() } else { "hdd".into() },
                ejectable,
            });
        }
    } else if is_removable && dev_type != "rom" {
        if let Some(dev_path) = dev.path.as_deref() {
            let mount_uri = format!("mount:{}", dev_path);
            if seen_paths.insert(mount_uri.clone()) {
                let name = dev
                    .label
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(str::to_string)
                    .unwrap_or_else(|| format!("USB ({})", dev.name));
                places.push(ThunarPlace {
                    category: "Devices".into(),
                    name,
                    path: mount_uri,
                    icon: "usb".into(),
                    ejectable: false,
                });
            }
        }
    }
}

#[tauri::command]
fn list_dir(path: String, state: tauri::State<'_, AppState>) -> Result<ListDirResult, String> {
    if path == "recent" {
        if let Ok(mut guard) = state.watched_dir.lock() {
            *guard = None;
        }
        return Ok(ListDirResult {
            resolved_path: "recent".into(),
            entries: read_recent_entries(),
        });
    }

    if path == "trash" {
        let trash_dir = dirs::data_local_dir()
            .map(|d| d.join("Trash/files"))
            .unwrap_or_else(|| {
                dirs::home_dir()
                    .unwrap_or_default()
                    .join(".local/share/Trash/files")
            });
        if let Ok(mut guard) = state.watched_dir.lock() {
            *guard = trash_dir.exists().then(|| trash_dir.to_string_lossy().into_owned());
        }
        let entries = if trash_dir.exists() {
            read_directory_entries(&trash_dir)?
        } else {
            Vec::new()
        };
        return Ok(ListDirResult {
            resolved_path: "trash".into(),
            entries,
        });
    }

    if path == "network" {
        if let Ok(mut guard) = state.watched_dir.lock() {
            *guard = None;
        }
        let entries = if let Some(gvfs_dir) = gvfs_dir_path() {
            read_directory_entries(&gvfs_dir)
                .unwrap_or_default()
                .into_iter()
                .filter(|e| !is_gvfs_device_name(&e.name))
                .collect()
        } else {
            Vec::new()
        };
        return Ok(ListDirResult {
            resolved_path: "network".into(),
            entries,
        });
    }

    let target_path = if path.is_empty() || path == "home" {
        dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"))
    } else {
        PathBuf::from(&path)
    };

    let entries = read_directory_entries(&target_path)?;
    let resolved = target_path.to_string_lossy().into_owned();
    if let Ok(mut guard) = state.watched_dir.lock() {
        *guard = Some(resolved.clone());
    }
    Ok(ListDirResult {
        resolved_path: resolved,
        entries,
    })
}

fn push_dir_place(places: &mut Vec<ThunarPlace>, category: &str, name: &str, path: PathBuf, icon: &str) {
    if path.exists() {
        places.push(ThunarPlace {
            category: category.into(),
            name: name.into(),
            path: path.to_string_lossy().into_owned(),
            icon: icon.into(),
            ejectable: false,
        });
    }
}

#[tauri::command]
fn get_thunar_places() -> Vec<ThunarPlace> {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"));
    let home_str = home.to_string_lossy().into_owned();
    let username = home
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Home".into());

    let mut places = vec![
        ThunarPlace { category: "Places".into(), name: "Computer".into(), path: "/".into(), icon: "computer".into(), ejectable: false },
        ThunarPlace { category: "Places".into(), name: username.clone(), path: home_str.clone(), icon: "home".into(), ejectable: false },
    ];

    push_dir_place(&mut places, "Places", "Desktop", dirs::desktop_dir().unwrap_or_else(|| home.join("Desktop")), "desktop");
    places.push(ThunarPlace { category: "Places".into(), name: "Recent".into(), path: "recent".into(), icon: "recent".into(), ejectable: false });
    places.push(ThunarPlace { category: "Places".into(), name: "Trash".into(), path: "trash".into(), icon: "trash".into(), ejectable: false });
    push_dir_place(&mut places, "Places", "Documents", dirs::document_dir().unwrap_or_else(|| home.join("Documents")), "documents");
    push_dir_place(&mut places, "Places", "Music", dirs::audio_dir().unwrap_or_else(|| home.join("Music")), "music");
    push_dir_place(&mut places, "Places", "Pictures", dirs::picture_dir().unwrap_or_else(|| home.join("Pictures")), "pictures");
    push_dir_place(&mut places, "Places", "Videos", dirs::video_dir().unwrap_or_else(|| home.join("Videos")), "videos");
    push_dir_place(&mut places, "Places", "Downloads", dirs::download_dir().unwrap_or_else(|| home.join("Downloads")), "downloads");

    places.push(ThunarPlace { category: "Devices".into(), name: "File System".into(), path: "/".into(), icon: "filesystem".into(), ejectable: false });

    let mut seen_device_paths = HashSet::from([String::from("/")]);

    if let Ok(output) = Command::new("lsblk")
        .args(["-J", "-o", "NAME,PATH,MOUNTPOINT,LABEL,FSTYPE,RM,HOTPLUG,TYPE"])
        .output()
    {
        if output.status.success() {
            if let Ok(parsed) = serde_json::from_slice::<LsblkOutput>(&output.stdout) {
                for dev in &parsed.blockdevices {
                    collect_lsblk_devices(dev, false, &mut places, &mut seen_device_paths);
                }
            }
        }
    }

    let hdd_path = home.join("HDD");
    if hdd_path.exists() {
        let p = hdd_path.to_string_lossy().into_owned();
        if seen_device_paths.insert(p.clone()) {
            places.push(ThunarPlace { category: "Devices".into(), name: "HDD".into(), path: p, icon: "hdd".into(), ejectable: false });
        }
    }

    for media_root in [
        PathBuf::from("/media").join(&username),
        PathBuf::from("/run/media").join(&username),
    ] {
        if let Ok(entries) = fs::read_dir(media_root) {
            for entry in entries.flatten() {
                let p_buf = entry.path();
                if p_buf.is_dir() {
                    let p = p_buf.to_string_lossy().into_owned();
                    if seen_device_paths.insert(p.clone()) {
                        let name = entry.file_name().to_string_lossy().into_owned();
                        places.push(ThunarPlace { category: "Devices".into(), name, path: p, icon: "usb".into(), ejectable: true });
                    }
                }
            }
        }
    }

    if let Some(gvfs_dir) = gvfs_dir_path() {
        if let Ok(entries) = fs::read_dir(gvfs_dir) {
            for entry in entries.flatten() {
                let raw_name = entry.file_name().to_string_lossy().into_owned();
                if is_gvfs_device_name(&raw_name) && entry.path().is_dir() {
                    let p = entry.path().to_string_lossy().into_owned();
                    if seen_device_paths.insert(p.clone()) {
                        places.push(ThunarPlace {
                            category: "Devices".into(),
                            name: format_gvfs_device_name(&raw_name),
                            path: p,
                            icon: "usb".into(),
                            ejectable: true,
                        });
                    }
                }
            }
        }
    }

    places.push(ThunarPlace { category: "Network".into(), name: "Browse Network".into(), path: "network".into(), icon: "network".into(), ejectable: false });

    places
}

fn query_device_mountpoint(device_path: &str) -> Option<String> {
    let lsblk_out = Command::new("lsblk")
        .args(["-n", "-o", "MOUNTPOINT", device_path])
        .output()
        .ok()?;
    if !lsblk_out.status.success() {
        return None;
    }
    String::from_utf8_lossy(&lsblk_out.stdout)
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty() && Path::new(line).exists())
        .map(str::to_string)
}

#[tauri::command]
fn mount_device(device_path: String) -> Result<String, String> {
    if !device_path.starts_with("/dev/") {
        return Err("Invalid block device path.".into());
    }

    if let Some(existing) = query_device_mountpoint(&device_path) {
        return Ok(existing);
    }

    let output = Command::new("udisksctl")
        .args(["mount", "-b", &device_path, "--no-user-interaction"])
        .output()
        .map_err(|e| format!("Failed to invoke udisksctl: {}", e))?;

    if !output.status.success() {
        if let Some(existing) = query_device_mountpoint(&device_path) {
            return Ok(existing);
        }
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "Unable to mount device.".into()
        } else {
            stderr
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    if let Some(idx) = stdout.find(" at ") {
        let mountpoint = stdout[idx + 4..].trim().trim_end_matches('.');
        if !mountpoint.is_empty() && Path::new(mountpoint).exists() {
            return Ok(mountpoint.to_string());
        }
    }

    if let Some(mp) = query_device_mountpoint(&device_path) {
        return Ok(mp);
    }

    Err("Device mounted, but mountpoint could not be determined.".into())
}

#[tauri::command]
fn unmount_device(target: String) -> Result<(), String> {
    if target.contains("/gvfs/") {
        let out = Command::new("gio")
            .args(["mount", "-u", &target])
            .output()
            .map_err(|e| format!("Failed to unmount GVFS device: {}", e))?;
        if out.status.success() {
            return Ok(());
        }
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if stderr.is_empty() { "Unable to unmount device.".into() } else { stderr });
    }

    let block_dev = if target.starts_with("/dev/") {
        target.clone()
    } else {
        let findmnt_out = Command::new("findmnt")
            .args(["-n", "-o", "SOURCE", "--target", &target])
            .output()
            .map_err(|e| format!("Failed to inspect mount source: {}", e))?;
        String::from_utf8_lossy(&findmnt_out.stdout).trim().to_string()
    };

    if block_dev.starts_with("/dev/") {
        let out = Command::new("udisksctl")
            .args(["unmount", "-b", &block_dev, "--no-user-interaction"])
            .output()
            .map_err(|e| format!("Failed to invoke udisksctl: {}", e))?;
        if out.status.success() {
            return Ok(());
        }
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if stderr.is_empty() { "Unable to unmount device.".into() } else { stderr });
    }

    let out = Command::new("gio")
        .args(["mount", "-u", &target])
        .output()
        .map_err(|e| format!("Failed to unmount device: {}", e))?;
    if out.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if stderr.is_empty() { "Unable to unmount device.".into() } else { stderr })
    }
}

#[tauri::command]
async fn save_file_dialog(default_name: String, initial_dir: Option<String>) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let base_dir = initial_dir
            .filter(|d| !d.is_empty() && Path::new(d).is_dir())
            .map(PathBuf::from)
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| PathBuf::from("/"));

        let clean_name = if default_name.trim().is_empty() {
            "Untitled.md".to_string()
        } else {
            default_name.trim().to_string()
        };
        let suggested = base_dir.join(clean_name);
        let suggested_str = suggested.to_string_lossy().into_owned();

        if let Ok(output) = Command::new("zenity")
            .args([
                "--file-selection",
                "--save",
                "--confirm-overwrite",
                "--title=Save File",
                &format!("--filename={}", suggested_str),
            ])
            .output()
        {
            if output.status.success() {
                let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return Ok(if chosen.is_empty() { None } else { Some(chosen) });
            }
            if output.status.code() == Some(1) {
                return Ok(None);
            }
        }

        if let Ok(output) = Command::new("kdialog")
            .args(["--getsavefilename", &suggested_str])
            .output()
        {
            if output.status.success() {
                let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return Ok(if chosen.is_empty() { None } else { Some(chosen) });
            }
            if output.status.code() == Some(1) {
                return Ok(None);
            }
        }

        Err("No system file dialog (zenity or kdialog) is available.".into())
    })
    .await
    .map_err(|e| e.to_string())?
}

fn spawn_detached(mut cmd: Command) -> std::io::Result<()> {
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut child = cmd.spawn()?;
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

#[tauri::command]
fn open_with_system(path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Err("File does not exist.".into());
    }

    let mut xdg = Command::new("xdg-open");
    xdg.arg(&path);
    if spawn_detached(xdg).is_ok() {
        return Ok(());
    }

    let mut gio = Command::new("gio");
    gio.args(["open", &path]);
    spawn_detached(gio).map_err(|e| format!("Failed to open with system application: {}", e))
}

#[tauri::command]
fn open_terminal_here(dir_path: String) -> Result<(), String> {
    let target = Path::new(&dir_path);
    let working_dir = if target.is_dir() {
        target.to_path_buf()
    } else {
        target
            .parent()
            .filter(|p| p.is_dir())
            .map(Path::to_path_buf)
            .or_else(dirs::home_dir)
            .unwrap_or_else(|| PathBuf::from("/"))
    };
    let dir_str = working_dir.to_string_lossy().into_owned();

    let mut xfce = Command::new("xfce4-terminal");
    xfce.arg(format!("--working-directory={}", dir_str));
    if spawn_detached(xfce).is_ok() {
        return Ok(());
    }

    for term in ["x-terminal-emulator", "gnome-terminal", "konsole", "xterm"] {
        let mut cmd = Command::new(term);
        cmd.current_dir(&working_dir);
        if spawn_detached(cmd).is_ok() {
            return Ok(());
        }
    }

    Err("No supported terminal emulator was found.".into())
}

#[tauri::command]
fn read_file(path: String) -> Result<String, String> {
    let meta = fs::metadata(&path).map_err(|e| e.to_string())?;
    const MAX_BYTES: u64 = 10 * 1024 * 1024;
    if meta.len() > MAX_BYTES {
        return Err("File is larger than 10 MB and cannot be opened in the editor.".into());
    }
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    if bytes.contains(&0) {
        return Err("Binary or non-UTF-8 file cannot be opened in the text editor.".into());
    }
    String::from_utf8(bytes)
        .map_err(|_| "Binary or non-UTF-8 file cannot be opened in the text editor.".into())
}

#[tauri::command]
fn write_file(path: String, content: String) -> Result<(), String> {
    fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn create_path(path: String, is_dir: bool) -> Result<(), String> {
    if Path::new(&path).exists() {
        return Err("An item with that name already exists.".into());
    }
    if is_dir {
        fs::create_dir_all(&path).map_err(|e| e.to_string())
    } else {
        if let Some(parent) = Path::new(&path).parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&path, "").map_err(|e| e.to_string())
    }
}

#[tauri::command]
fn rename_path(old_path: String, new_path: String) -> Result<(), String> {
    if old_path != new_path && Path::new(&new_path).exists() {
        return Err("An item with that name already exists.".into());
    }
    fs::rename(&old_path, &new_path).map_err(|e| e.to_string())
}

#[tauri::command]
fn trash_path(path: String) -> Result<(), String> {
    let out = Command::new("gio")
        .args(["trash", &path])
        .output()
        .map_err(|e| format!("Failed to invoke gio trash: {}", e))?;
    if out.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if stderr.is_empty() {
            "Failed to move item to Trash.".into()
        } else {
            stderr
        })
    }
}

#[tauri::command]
fn empty_trash() -> Result<(), String> {
    if let Ok(out) = Command::new("gio").args(["trash", "--empty"]).output() {
        if out.status.success() {
            return Ok(());
        }
    }

    let trash_root = dirs::data_local_dir()
        .map(|d| d.join("Trash"))
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_default().join(".local/share/Trash"));

    for sub in ["files", "info"] {
        let dir = trash_root.join(sub);
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let p = entry.path();
                let is_dir = fs::symlink_metadata(&p)
                    .map(|m| m.is_dir() && !m.file_type().is_symlink())
                    .unwrap_or(false);
                if is_dir {
                    fs::remove_dir_all(&p).map_err(|e| e.to_string())?;
                } else {
                    fs::remove_file(&p).map_err(|e| e.to_string())?;
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn delete_path(path: String, is_dir: bool) -> Result<(), String> {
    let sym_meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
    if sym_meta.file_type().is_symlink() || !is_dir {
        fs::remove_file(&path).map_err(|e| e.to_string())
    } else {
        fs::remove_dir_all(&path).map_err(|e| e.to_string())
    }
}

fn unique_dest_path(dest_dir: &Path, original_name: &str, is_copy: bool) -> PathBuf {
    let candidate = dest_dir.join(original_name);
    if !candidate.exists() {
        return candidate;
    }

    let name_path = Path::new(original_name);
    let stem = name_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(original_name);
    let ext = name_path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e))
        .unwrap_or_default();

    let tag = if is_copy { "copy" } else { "moved" };
    let first = dest_dir.join(format!("{} ({}){}", stem, tag, ext));
    if !first.exists() {
        return first;
    }

    let mut idx = 2;
    loop {
        let next = dest_dir.join(format!("{} ({} {}){}", stem, tag, idx, ext));
        if !next.exists() {
            return next;
        }
        idx += 1;
    }
}

fn copy_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    let sym_meta = fs::symlink_metadata(src).map_err(|e| e.to_string())?;
    if sym_meta.file_type().is_symlink() {
        let target = fs::read_link(src).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(target, dst).map_err(|e| e.to_string())?;
        }
        return Ok(());
    }

    if sym_meta.is_dir() {
        fs::create_dir_all(dst).map_err(|e| e.to_string())?;
        let entries = fs::read_dir(src).map_err(|e| e.to_string())?;
        for entry in entries {
            let entry = entry.map_err(|e| e.to_string())?;
            copy_recursive(&entry.path(), &dst.join(entry.file_name()))?;
        }
        return Ok(());
    }

    fs::copy(src, dst).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn copy_paths(sources: Vec<String>, dest_dir: String) -> Result<Vec<String>, String> {
    let dest = Path::new(&dest_dir);
    if !dest.is_dir() {
        return Err("Destination folder does not exist.".into());
    }

    let mut created = Vec::new();
    for src_str in sources {
        let src = Path::new(&src_str);
        if !src.exists() && fs::symlink_metadata(src).is_err() {
            return Err(format!("Source does not exist: {}", src_str));
        }
        let name = src
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| "Invalid source filename.".to_string())?;

        // Prevent copying a folder into itself
        if src.is_dir() && (dest == src || dest.starts_with(src)) {
            return Err(format!("Cannot copy '{}' into itself.", name));
        }

        let target = unique_dest_path(dest, name, true);
        copy_recursive(src, &target)?;
        created.push(target.to_string_lossy().into_owned());
    }
    Ok(created)
}

#[tauri::command]
fn move_paths(sources: Vec<String>, dest_dir: String) -> Result<Vec<String>, String> {
    let dest = Path::new(&dest_dir);
    if !dest.is_dir() {
        return Err("Destination folder does not exist.".into());
    }

    let mut moved = Vec::new();
    for src_str in sources {
        let src = Path::new(&src_str);
        if !src.exists() && fs::symlink_metadata(src).is_err() {
            return Err(format!("Source does not exist: {}", src_str));
        }
        let name = src
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| "Invalid source filename.".to_string())?;

        if src.parent() == Some(dest) {
            moved.push(src_str);
            continue;
        }

        if src.is_dir() && (dest == src || dest.starts_with(src)) {
            return Err(format!("Cannot move '{}' into itself.", name));
        }

        let target = dest.join(name);
        if target.exists() {
            return Err(format!("'{}' already exists in the destination folder.", name));
        }

        if fs::rename(src, &target).is_err() {
            // Cross-device fallback (e.g., Home <-> USB drive)
            copy_recursive(src, &target)?;
            let is_dir = fs::symlink_metadata(src)
                .map(|m| m.is_dir() && !m.file_type().is_symlink())
                .unwrap_or(false);
            if is_dir {
                fs::remove_dir_all(src).map_err(|e| e.to_string())?;
            } else {
                fs::remove_file(src).map_err(|e| e.to_string())?;
            }
        }
        moved.push(target.to_string_lossy().into_owned());
    }
    Ok(moved)
}

#[tauri::command]
fn get_launch_args() -> Vec<String> {
    let cwd = std::env::current_dir().ok();
    std::env::args()
        .skip(1)
        .filter(|arg| !arg.starts_with('-'))
        .filter_map(|arg| {
            let p = PathBuf::from(&arg);
            let abs = if p.is_absolute() {
                p
            } else if let Some(ref c) = cwd {
                c.join(p)
            } else {
                p
            };
            abs.exists().then(|| abs.canonicalize().unwrap_or(abs).to_string_lossy().into_owned())
        })
        .collect()
}

#[tauri::command]
fn stat_paths(paths: Vec<String>) -> Vec<PathStat> {
    paths
        .into_iter()
        .map(|p| {
            let path_obj = Path::new(&p);
            if let Ok(meta) = fs::metadata(path_obj) {
                PathStat {
                    path: p,
                    exists: true,
                    is_dir: meta.is_dir(),
                    modified_ms: system_time_to_ms(meta.modified()),
                }
            } else {
                PathStat {
                    path: p,
                    exists: false,
                    is_dir: false,
                    modified_ms: None,
                }
            }
        })
        .collect()
}

fn dir_names_signature(path: &Path) -> String {
    let Ok(entries) = fs::read_dir(path) else {
        return String::new();
    };
    let mut names: Vec<String> = entries
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names.join("|")
}

fn compute_dir_content_signature(dir: &str) -> String {
    let Ok(entries) = fs::read_dir(dir) else {
        return String::new();
    };
    let mut parts: Vec<String> = entries
        .flatten()
        .map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            let meta = fs::symlink_metadata(e.path()).ok();
            let size = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let mtime = meta
                .as_ref()
                .and_then(|m| system_time_to_ms(m.modified()))
                .unwrap_or(0);
            format!("{}:{}:{}", name, size, mtime)
        })
        .collect();
    parts.sort();
    parts.join("|")
}

fn compute_device_signature() -> String {
    let home = dirs::home_dir().unwrap_or_default();
    let username = home
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();

    let mounts = fs::read_to_string("/proc/mounts").unwrap_or_default();
    let sys_block = dir_names_signature(Path::new("/sys/block"));
    let media = dir_names_signature(&PathBuf::from("/media").join(&username));
    let run_media = dir_names_signature(&PathBuf::from("/run/media").join(&username));
    let gvfs = gvfs_dir_path()
        .map(|p| dir_names_signature(&p))
        .unwrap_or_default();

    format!("{}#{}#{}#{}#{}", mounts, sys_block, media, run_media, gvfs)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(AppState {
      watched_dir: Mutex::new(None),
    })
    .invoke_handler(tauri::generate_handler![
        list_dir,
        get_thunar_places,
        mount_device,
        unmount_device,
        open_with_system,
        open_terminal_here,
        save_file_dialog,
        read_file,
        write_file,
        create_path,
        rename_path,
        trash_path,
        empty_trash,
        delete_path,
        copy_paths,
        move_paths,
        get_launch_args,
        stat_paths
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // Watch devices/mounts AND active directory in real time
      let app_handle = app.handle().clone();
      std::thread::spawn(move || {
        let mut last_device_sig = compute_device_signature();
        let mut last_places = get_thunar_places();
        let mut last_watched_path: Option<String> = None;
        let mut last_dir_sig = String::new();

        loop {
          std::thread::sleep(Duration::from_millis(1000));

          let device_sig = compute_device_signature();
          if device_sig != last_device_sig {
            last_device_sig = device_sig;
            let next_places = get_thunar_places();
            if next_places != last_places {
              last_places = next_places.clone();
              let _ = app_handle.emit("places-changed", next_places);
            }
          }

          let current_watched = app_handle
            .state::<AppState>()
            .watched_dir
            .lock()
            .ok()
            .and_then(|g| g.clone());

          if current_watched != last_watched_path {
            last_watched_path = current_watched.clone();
            last_dir_sig = current_watched
              .as_deref()
              .map(compute_dir_content_signature)
              .unwrap_or_default();
          } else if let Some(ref dir_path) = current_watched {
            let sig = compute_dir_content_signature(dir_path);
            if sig != last_dir_sig {
              last_dir_sig = sig;
              let _ = app_handle.emit("dir-changed", dir_path.clone());
            }
          }
        }
      });

      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
