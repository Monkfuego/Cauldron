import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openPath } from "@tauri-apps/plugin-opener";
import type { FileTreeNode, StarterFileInput, WorkspaceCreationResult } from "@/types";

export interface AiCompletionRequest {
  provider: string;
  model: string;
  base_url: string;
  system_prompt: string;
  user_prompt: string;
  temperature?: number;
  json_mode: boolean;
}

export interface AiCompletionResponse {
  content: string;
  model: string;
  tokens_used: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function dbQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  return invoke<T[]>("db_query", { sql, params });
}

export async function dbExecute(sql: string, params: unknown[] = []): Promise<number> {
  return invoke<number>("db_execute", { sql, params });
}

export async function dbBackup(targetPath: string): Promise<string> {
  return invoke<string>("db_backup", { targetPath });
}

export async function dbGetInfo(): Promise<string> {
  return invoke<string>("db_get_info");
}

export async function fsPreviewWorkspace(
  workspaceRoot: string,
  projectFolderName: string,
  folders: string[],
  files: StarterFileInput[]
): Promise<[string, FileTreeNode[]]> {
  return invoke<[string, FileTreeNode[]]>("fs_preview_workspace", {
    workspaceRoot,
    projectFolderName,
    folders,
    files,
  });
}

export async function fsCreateWorkspace(
  workspaceRoot: string,
  projectFolderName: string,
  folders: string[],
  files: StarterFileInput[],
  overwriteExisting = false
): Promise<WorkspaceCreationResult> {
  return invoke<WorkspaceCreationResult>("fs_create_workspace", {
    workspaceRoot,
    projectFolderName,
    folders,
    files,
    overwriteExisting,
  });
}

export async function fsListDirectory(projectFolder: string): Promise<FileTreeNode[]> {
  return invoke<FileTreeNode[]>("fs_list_directory", { projectFolder });
}

export async function fsWriteProjectFile(
  workspaceRoot: string,
  projectFolder: string,
  relativePath: string,
  content: string,
  overwrite = false
): Promise<string> {
  return invoke<string>("fs_write_project_file", {
    workspaceRoot,
    projectFolder,
    relativePath,
    content,
    overwrite,
  });
}

export async function aiSetApiKey(provider: string, apiKey: string): Promise<void> {
  return invoke<void>("ai_set_api_key", { provider, apiKey });
}

export async function aiHasApiKey(provider: string): Promise<boolean> {
  return invoke<boolean>("ai_has_api_key", { provider });
}

export async function aiComplete(request: AiCompletionRequest): Promise<AiCompletionResponse> {
  return invoke<AiCompletionResponse>("ai_complete", { request });
}

export async function pickFolder(title = "Select Workspace Folder"): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title,
  });
  return typeof selected === "string" ? selected : null;
}

export async function openFolderInOs(folderPath: string): Promise<void> {
  await openPath(folderPath);
}
