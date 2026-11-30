use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FileTreeNode {
    pub name: String,
    pub relative_path: String,
    pub is_dir: bool,
    pub exists: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StarterFileInput {
    pub relative_path: String,
    pub content: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WorkspaceCreationResult {
    pub project_folder_path: String,
    pub created_dirs: Vec<String>,
    pub created_files: Vec<String>,
    pub skipped_existing_files: Vec<String>,
}

/// Sanitize a folder or file name so it is safe on Windows and Unix filesystems.
pub fn sanitize_name(input: &str) -> String {
    let cleaned: String = input
        .trim()
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            _ => c,
        })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join("_");
    if collapsed.is_empty() {
        "Untitled_Project".to_string()
    } else {
        collapsed
    }
}

/// Ensure a relative path has no `..` traversal or absolute root components.
pub fn validate_relative_path(rel: &str) -> Result<PathBuf, String> {
    let path = Path::new(rel);
    let mut clean = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!("Unsafe path component in '{rel}'"));
            }
        }
    }
    if clean.as_os_str().is_empty() {
        return Err("Path cannot be empty".to_string());
    }
    Ok(clean)
}

/// Verify that `target` resolves inside `approved_root`.
pub fn ensure_within_workspace(approved_root: &Path, target: &Path) -> Result<PathBuf, String> {
    if !approved_root.exists() {
        return Err(format!(
            "Workspace root '{}' does not exist",
            approved_root.display()
        ));
    }
    let canon_root = approved_root
        .canonicalize()
        .map_err(|e| format!("Failed to resolve workspace root: {e}"))?;

    // Target might not exist yet; canonicalize its deepest existing ancestor
    let mut probe = target.to_path_buf();
    let mut tail: Vec<std::ffi::OsString> = Vec::new();
    while !probe.exists() {
        if let Some(name) = probe.file_name() {
            tail.push(name.to_os_string());
        } else {
            return Err("Invalid target path".to_string());
        }
        if !probe.pop() {
            return Err("Invalid target path".to_string());
        }
    }
    let mut resolved = probe
        .canonicalize()
        .map_err(|e| format!("Failed to resolve target ancestor: {e}"))?;
    for part in tail.into_iter().rev() {
        resolved.push(part);
    }

    if !resolved.starts_with(&canon_root) {
        return Err(format!(
            "Safety block: '{}' is outside approved workspace root '{}'",
            resolved.display(),
            canon_root.display()
        ));
    }
    Ok(resolved)
}

pub fn preview_workspace(
    workspace_root: &str,
    project_folder_name: &str,
    folders: &[String],
    files: &[StarterFileInput],
) -> Result<(String, Vec<FileTreeNode>), String> {
    let root = Path::new(workspace_root);
    let safe_project_name = sanitize_name(project_folder_name);
    let project_dir = ensure_within_workspace(root, &root.join(&safe_project_name))?;

    let mut nodes = Vec::new();
    for folder in folders {
        let rel = validate_relative_path(folder)?;
        let full = project_dir.join(&rel);
        nodes.push(FileTreeNode {
            name: rel
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| folder.clone()),
            relative_path: rel.to_string_lossy().replace('\\', "/"),
            is_dir: true,
            exists: full.exists(),
        });
    }
    for file in files {
        let rel = validate_relative_path(&file.relative_path)?;
        let full = project_dir.join(&rel);
        nodes.push(FileTreeNode {
            name: rel
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| file.relative_path.clone()),
            relative_path: rel.to_string_lossy().replace('\\', "/"),
            is_dir: false,
            exists: full.exists(),
        });
    }

    Ok((project_dir.to_string_lossy().to_string(), nodes))
}

pub fn create_project_workspace(
    workspace_root: &str,
    project_folder_name: &str,
    folders: &[String],
    files: &[StarterFileInput],
    overwrite_existing: bool,
) -> Result<WorkspaceCreationResult, String> {
    let root = Path::new(workspace_root);
    let safe_project_name = sanitize_name(project_folder_name);
    let project_dir = ensure_within_workspace(root, &root.join(&safe_project_name))?;

    fs::create_dir_all(&project_dir)
        .map_err(|e| format!("Failed to create project root '{}': {e}", project_dir.display()))?;

    let mut created_dirs = Vec::new();
    for folder in folders {
        let rel = validate_relative_path(folder)?;
        let target_dir = ensure_within_workspace(&project_dir, &project_dir.join(&rel))?;
        fs::create_dir_all(&target_dir)
            .map_err(|e| format!("Failed to create folder '{}': {e}", target_dir.display()))?;
        created_dirs.push(rel.to_string_lossy().replace('\\', "/"));
    }

    let mut created_files = Vec::new();
    let mut skipped_existing_files = Vec::new();
    for file in files {
        let rel = validate_relative_path(&file.relative_path)?;
        let target_file = ensure_within_workspace(&project_dir, &project_dir.join(&rel))?;
        if let Some(parent) = target_file.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create parent folder: {e}"))?;
        }
        if target_file.exists() && !overwrite_existing {
            skipped_existing_files.push(rel.to_string_lossy().replace('\\', "/"));
            continue;
        }
        fs::write(&target_file, &file.content)
            .map_err(|e| format!("Failed to write file '{}': {e}", target_file.display()))?;
        created_files.push(rel.to_string_lossy().replace('\\', "/"));
    }

    Ok(WorkspaceCreationResult {
        project_folder_path: project_dir.to_string_lossy().to_string(),
        created_dirs,
        created_files,
        skipped_existing_files,
    })
}

pub fn list_project_directory(project_folder: &str) -> Result<Vec<FileTreeNode>, String> {
    let root = Path::new(project_folder);
    if !root.exists() {
        return Err("Project folder does not exist on disk".to_string());
    }
    let mut results = Vec::new();
    collect_entries(root, root, &mut results, 0)?;
    Ok(results)
}

fn collect_entries(
    base: &Path,
    current: &Path,
    out: &mut Vec<FileTreeNode>,
    depth: usize,
) -> Result<(), String> {
    if depth > 4 {
        return Ok(());
    }
    let mut entries: Vec<_> = fs::read_dir(current)
        .map_err(|e| format!("Failed to read directory: {e}"))?
        .filter_map(|e| e.ok())
        .collect();
    entries.sort_by_key(|e| (!e.path().is_dir(), e.file_name()));

    for entry in entries {
        let path = entry.path();
        let rel = path
            .strip_prefix(base)
            .unwrap_or(&path)
            .to_string_lossy()
            .replace('\\', "/");
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = path.is_dir();
        out.push(FileTreeNode {
            name,
            relative_path: rel,
            is_dir,
            exists: true,
        });
        if is_dir {
            collect_entries(base, &path, out, depth + 1)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_name_and_path_traversal_block() {
        assert_eq!(sanitize_name("Acme: Surgical/App?"), "Acme__Surgical_App_");
        assert!(validate_relative_path("../../etc/passwd").is_err());
        assert!(validate_relative_path("04_Development/Backend/main.ts").is_ok());
    }
}
