use serde_json::Value;
use std::{
    fs,
    io::{self, Read},
    path::Path,
};

pub(super) fn allowed(label: &str) -> bool {
    matches!(label, "main" | "settings")
}

pub(super) fn manifest(root: &Path) -> Result<Option<Value>, &'static str> {
    let bytes = match read(root, "manifest.json", 64 * 1024) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("local_role_manifest_unavailable"),
    };
    serde_json::from_slice::<Value>(&bytes)
        .ok()
        .filter(Value::is_object)
        .map(Some)
        .ok_or("local_role_manifest_invalid")
}

pub(super) fn sheet(root: &Path) -> Result<Vec<u8>, &'static str> {
    let bytes = read(root, "sheet.webp", 16 * 1024 * 1024)
        .map_err(|_| "local_role_sheet_unavailable")?;
    if !static_sheet(&bytes) {
        return Err("local_role_sheet_invalid");
    }
    Ok(bytes)
}

fn redirect(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        // Reject junctions as well as symbolic links.
        meta.file_attributes() & 0x400 != 0 // FILE_ATTRIBUTE_REPARSE_POINT
    }
    #[cfg(not(windows))]
    {
        meta.is_symlink()
    }
}

// Only called with the two literal filenames above. Never follow a path from JSON.
fn read(root: &Path, filename: &str, limit: u64) -> io::Result<Vec<u8>> {
    let roles = root.join("local-roles");
    let primary = roles.join("primary");
    for dir in [root, roles.as_path(), primary.as_path()] {
        let meta = fs::symlink_metadata(dir)?;
        if !meta.is_dir() || redirect(&meta) {
            return Err(io::ErrorKind::InvalidInput.into());
        }
    }
    let path = primary.join(filename);
    let meta = fs::symlink_metadata(&path)?;
    if !meta.is_file() || redirect(&meta) || meta.len() > limit {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut options = fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options.custom_flags(0x0020_0000); // FILE_FLAG_OPEN_REPARSE_POINT
    }
    let file = options.open(path)?;
    let meta = file.metadata()?;
    if !meta.is_file() || redirect(&meta) || meta.len() > limit {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    file.take(limit + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 != meta.len() {
        return Err(io::ErrorKind::InvalidData.into());
    }
    Ok(bytes)
}

// Reject animated and oversized WebP before asking the webview to decode it.
// The decoder still validates the bitstream; the renderer checks the grid.
fn static_sheet(data: &[u8]) -> bool {
    let u32le = |p: &[u8]| u32::from_le_bytes([p[0], p[1], p[2], p[3]]);
    let u24le = |p: &[u8]| u32::from_le_bytes([p[0], p[1], p[2], 0]);
    if data.len() < 12 || &data[..4] != b"RIFF" || &data[8..12] != b"WEBP"
        || u32le(&data[4..]) as usize != data.len() - 8
    {
        return false;
    }
    let mut rest = &data[12..];
    let mut canvas = None;
    let mut image = None;
    while rest.len() >= 8 {
        let kind = &rest[..4];
        let n = u32le(&rest[4..]) as usize;
        rest = &rest[8..];
        if n > rest.len() || n + n % 2 > rest.len() {
            return false;
        }
        let chunk = &rest[..n];
        rest = &rest[n + n % 2..];
        match kind {
            b"ANIM" | b"ANMF" => return false,
            b"VP8X" => {
                if n != 10 || chunk[0] & 2 != 0 || canvas.is_some() || image.is_some() {
                    return false;
                }
                canvas = Some((1 + u24le(&chunk[4..]), 1 + u24le(&chunk[7..])));
            }
            b"VP8L" => {
                if image.is_some() || n < 5 || chunk[0] != 0x2f {
                    return false;
                }
                let dims = u32le(&chunk[1..]);
                image = Some(((dims & 0x3fff) + 1, ((dims >> 14) & 0x3fff) + 1));
            }
            b"VP8 " => {
                if image.is_some() || n < 10 || chunk[3..6] != [0x9d, 1, 0x2a] {
                    return false;
                }
                let dims = u32le(&chunk[6..]);
                image = Some((dims & 0x3fff, (dims >> 16) & 0x3fff));
            }
            _ => {}
        }
    }
    rest.is_empty() && matches!(image, Some((1..=4096, 1..=4096)))
        && (canvas.is_none() || canvas == image)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    struct Fixture(std::path::PathBuf);

    impl Fixture {
        fn new() -> Self {
            static NEXT: AtomicUsize = AtomicUsize::new(0);
            let root = std::env::temp_dir().join(format!(
                "personal-pet-role-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir(&root).unwrap();
            fs::create_dir_all(root.join("local-roles/primary")).unwrap();
            Self(root)
        }
        fn path(&self, file: &str) -> std::path::PathBuf {
            self.0.join("local-roles/primary").join(file)
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            for name in ["manifest.json", "sheet.webp"] {
                let _ = fs::remove_file(self.path(name));
            }
            let _ = fs::remove_dir(self.path(""));
            let _ = fs::remove_dir(self.0.join("local-roles"));
            let _ = fs::remove_dir(&self.0);
        }
    }

    #[test]
    fn only_pet_and_settings_can_request_local_roles() {
        assert!(allowed("main"));
        assert!(allowed("settings"));
        for name in ["", "preview", "MAIN", "settings/other"] {
            assert!(!allowed(name));
        }
    }

    #[test]
    fn missing_manifest_is_an_unconfigured_pack_not_an_error() {
        let f = Fixture::new();
        assert_eq!(manifest(&f.0).unwrap(), None);
        assert!(sheet(&f.0).is_err());
        assert!(!f.path("manifest.json").exists());
        let missing = f.0.join("missing");
        assert_eq!(manifest(&missing).unwrap(), None);
        assert!(!missing.exists());
    }

    #[test]
    fn only_bounded_json_objects_are_accepted() {
        let f = Fixture::new();
        let path = f.path("manifest.json");
        for bytes in [&b"[]"[..], b"null", b"{", b"", b"\xff"] {
            fs::write(&path, bytes).unwrap();
            assert!(manifest(&f.0).is_err());
        }
        let mut bytes = br#"{"version":1}"#.to_vec();
        bytes.resize(64 * 1024, b' ');
        fs::write(&path, &bytes).unwrap();
        assert_eq!(manifest(&f.0).unwrap().unwrap()["version"], 1);
        bytes.push(b' ');
        fs::write(&path, &bytes).unwrap();
        assert!(manifest(&f.0).is_err());
    }

    #[test]
    fn ignores_manifest_supplied_paths_and_rejects_non_webp_and_oversized_files() {
        let f = Fixture::new();
        fs::write(f.path("manifest.json"), br#"{"sheet":"manifest.json"}"#).unwrap();
        assert!(sheet(&f.0).is_err());
        let path = f.path("sheet.webp");
        fs::write(&path, b"not an image").unwrap();
        assert!(sheet(&f.0).is_err());
        let file = fs::File::create(&path).unwrap();
        file.set_len(16 * 1024 * 1024 + 1).unwrap();
        drop(file);
        assert!(sheet(&f.0).is_err());
    }

    // Tiny header fixtures only; the frontend decoder checks the complete bitstream.
    #[test]
    fn sheet_preflight_checks_dimensions_and_animation_before_webview_decode() {
        let f = Fixture::new();
        let path = f.path("sheet.webp");
        let mut bytes = b"RIFF\x12\0\0\0WEBPVP8L\x05\0\0\0\x2f\0\0\0\0\0".to_vec();
        fs::write(&path, &bytes).unwrap();
        assert_eq!(sheet(&f.0).unwrap(), bytes);
        bytes[22] = 0x10; // 4097px wide
        fs::write(&path, &bytes).unwrap();
        assert!(sheet(&f.0).is_err());
        fs::write(&path, b"RIFF\x16\0\0\0WEBPVP8X\x0a\0\0\0\x02\0\0\0\0\0\0\0\0\0").unwrap();
        assert!(sheet(&f.0).is_err());
        fs::write(&path, b"RIFF\x16\0\0\0WEBPVP8 \x0a\0\0\0\0\0\0\x9d\x01\x2a\x01\0\x01\0").unwrap();
        assert!(sheet(&f.0).is_ok());
    }

    #[test]
    fn directories_do_not_pass_as_files() {
        let f = Fixture::new();
        let path = f.path("manifest.json");
        fs::create_dir(&path).unwrap();
        let result = manifest(&f.0);
        fs::remove_dir(&path).unwrap();
        assert!(result.is_err());
    }
}
