// Look for a GGUF string metadata record, never a model name or a vocabulary token.
use std::io::Read;
pub fn switchable(reader: impl Read) -> bool {
    let key = b"tokenizer.chat_template";
    let marker = [
        &(key.len() as u64).to_le_bytes()[..],
        key,
        &8u32.to_le_bytes(),
    ]
    .concat();
    let mut buffer = Vec::new();
    let mut reader = reader.take(64 * 1024 * 1024);
    let mut chunk = [0; 65536];
    while let Ok(n) = reader.read(&mut chunk) {
        if n == 0 {
            break;
        }
        buffer.extend_from_slice(&chunk[..n]);
        if let Some(start) = memchr::memmem::find(&buffer, &marker) {
            let mut rest = (&buffer[start + marker.len()..]).chain(reader);
            let mut len = [0; 8];
            if rest.read_exact(&mut len).is_err() {
                return false;
            }
            let len = u64::from_le_bytes(len);
            if len > 1024 * 1024 {
                return false;
            }
            let mut template = vec![0; len as usize];
            return rest.read_exact(&mut template).is_ok()
                && std::str::from_utf8(&template).is_ok_and(|s| {
                    s.split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
                        .any(|word| word == "enable_thinking")
                });
        }
        buffer.drain(..buffer.len().saturating_sub(marker.len()));
    }
    false
}
#[test]
fn template_switch() {
    let text = b"{% if enable_thinking %}";
    let mut data = vec![0; 65527];
    data.extend_from_slice(&23u64.to_le_bytes());
    data.extend_from_slice(b"tokenizer.chat_template");
    data.extend_from_slice(&8u32.to_le_bytes());
    data.extend_from_slice(&(text.len() as u64).to_le_bytes());
    data.extend_from_slice(text);
    assert!(switchable(&data[..]));
    assert!(!switchable(&data[..data.len() - 1]));
    assert!(!switchable(&text[..]));
}
