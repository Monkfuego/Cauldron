pub mod ai_fs_commands;
pub mod billing_commands;
pub mod bridge_commands;
pub mod clients_finance_commands;
pub mod dashboard_commands;
pub mod extras_commands;
pub mod forms_qa_commands;
pub mod playbooks_commands;
pub mod projects_commands;

#[cfg(windows)]
pub fn hide_console(mut cmd: std::process::Command) -> std::process::Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

#[cfg(not(windows))]
pub fn hide_console(cmd: std::process::Command) -> std::process::Command {
    cmd
}
