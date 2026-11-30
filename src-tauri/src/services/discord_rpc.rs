use serde_json::json;
use std::io::{Read, Write};
use std::sync::{Mutex, OnceLock};

struct DiscordSession {
    client_id: String,
    start_epoch: u64,
    #[cfg(target_os = "windows")]
    pipe: std::fs::File,
    #[cfg(not(target_os = "windows"))]
    pipe: std::os::unix::net::UnixStream,
}

static DISCORD_SESSION: OnceLock<Mutex<Option<DiscordSession>>> = OnceLock::new();

pub fn encode_ipc_frame(opcode: u32, payload: &str) -> Vec<u8> {
    let bytes = payload.as_bytes();
    let mut frame = Vec::with_capacity(8 + bytes.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
    frame.extend_from_slice(bytes);
    frame
}

fn read_ipc_frame(stream: &mut impl Read) -> Result<(u32, String), String> {
    let mut header = [0u8; 8];
    stream
        .read_exact(&mut header)
        .map_err(|e| format!("Discord IPC read header failed: {e}"))?;
    let op = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    let mut buf = vec![0u8; len.min(65536)];
    stream
        .read_exact(&mut buf)
        .map_err(|e| format!("Discord IPC read body failed: {e}"))?;
    Ok((op, String::from_utf8_lossy(&buf).to_string()))
}

#[cfg(target_os = "windows")]
fn open_discord_pipe() -> Result<std::fs::File, String> {
    for i in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{i}");
        if let Ok(file) = std::fs::OpenOptions::new().read(true).write(true).open(&path) {
            return Ok(file);
        }
    }
    Err("Discord desktop client is not running locally".to_string())
}

#[cfg(not(target_os = "windows"))]
fn open_discord_pipe() -> Result<std::os::unix::net::UnixStream, String> {
    let runtime_dir = std::env::var("XDG_RUNTIME_DIR")
        .or_else(|_| std::env::var("TMPDIR"))
        .unwrap_or_else(|_| "/tmp".to_string());
    for i in 0..10 {
        let path = format!("{runtime_dir}/discord-ipc-{i}");
        if let Ok(stream) = std::os::unix::net::UnixStream::connect(&path) {
            return Ok(stream);
        }
    }
    Err("Discord desktop client is not running locally".to_string())
}

pub fn build_activity_payload(
    client_id: &str,
    details: &str,
    state: &str,
    large_image: &str,
    start_epoch: u64,
    clear: bool,
) -> String {
    let pid = std::process::id();
    let nonce = uuid::Uuid::new_v4().to_string();
    let img = if large_image.trim().is_empty() {
        "cauldron"
    } else {
        large_image.trim()
    };
    let activity = if clear {
        serde_json::Value::Null
    } else {
        json!({
            "details": details,
            "state": state,
            "timestamps": { "start": start_epoch },
            "assets": {
                "large_image": img,
                "large_text": "Cauldron — Fernace Lab"
            },
            "instance": true
        })
    };
    let _ = client_id;
    json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": pid,
            "activity": activity
        },
        "nonce": nonce
    })
    .to_string()
}

pub fn update_presence(
    client_id: &str,
    details: &str,
    state: &str,
    large_image: &str,
) -> Result<bool, String> {
    let cid = client_id.trim();
    if cid.is_empty() {
        return Err("Discord Application Client ID is required".to_string());
    }
    let lock = DISCORD_SESSION.get_or_init(|| Mutex::new(None));
    let mut guard = lock.lock().map_err(|e| e.to_string())?;

    let needs_reconnect = match &*guard {
        Some(sess) => sess.client_id != cid,
        None => true,
    };

    if needs_reconnect {
        *guard = None;
        let mut pipe = open_discord_pipe()?;
        let handshake = json!({ "v": 1, "client_id": cid }).to_string();
        pipe.write_all(&encode_ipc_frame(0, &handshake))
            .map_err(|e| format!("Discord handshake write failed: {e}"))?;
        let _ = read_ipc_frame(&mut pipe)?;
        let now_epoch = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        *guard = Some(DiscordSession {
            client_id: cid.to_string(),
            start_epoch: now_epoch,
            pipe,
        });
    }

    if let Some(sess) = guard.as_mut() {
        let payload = build_activity_payload(cid, details, state, large_image, sess.start_epoch, false);
        if sess.pipe.write_all(&encode_ipc_frame(1, &payload)).is_err() {
            *guard = None;
            return Err("Lost connection to Discord IPC".to_string());
        }
        let _ = read_ipc_frame(&mut sess.pipe);
        return Ok(true);
    }

    Ok(false)
}

pub fn clear_presence() -> Result<(), String> {
    let lock = DISCORD_SESSION.get_or_init(|| Mutex::new(None));
    let mut guard = lock.lock().map_err(|e| e.to_string())?;
    if let Some(mut sess) = guard.take() {
        let payload = build_activity_payload(&sess.client_id, "", "", "cauldron", sess.start_epoch, true);
        let _ = sess.pipe.write_all(&encode_ipc_frame(1, &payload));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_discord_ipc_frame_encoding_and_payload() {
        let frame = encode_ipc_frame(0, r#"{"v":1}"#);
        assert_eq!(&frame[0..4], &0u32.to_le_bytes());
        assert_eq!(&frame[4..8], &7u32.to_le_bytes());
        assert_eq!(&frame[8..], br#"{"v":1}"#);

        let act = build_activity_payload("12345", "Working on SaaS App", "Code Studio", "cauldron", 1700000000, false);
        assert!(act.contains("SET_ACTIVITY"));
        assert!(act.contains("Working on SaaS App"));
        assert!(act.contains("Cauldron"));
    }
}
