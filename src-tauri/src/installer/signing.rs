use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};

fn decode(data: &[u8]) -> Result<String, String> {
    String::from_utf8(
        STANDARD
            .decode(data.trim_ascii())
            .map_err(|_| "Invalid signing data")?,
    )
    .map_err(|_| "Invalid signing data".into())
}
pub(super) fn version(s: &str) -> Result<[u32; 3], String> {
    let mut parts = s.split('.');
    let mut v = [0; 3];
    for n in &mut v {
        let p = parts.next().ok_or("Missing version")?;
        *n = p.parse().map_err(|_| "Invalid version")?;
        if n.to_string() != p {
            return Err("Invalid version".into());
        }
    }
    if parts.next().is_some() {
        return Err("Invalid version".into());
    }
    Ok(v)
}
pub(super) fn signed(sig: &[u8], name: &str, v: &str) -> Result<Signature, String> {
    let sig = Signature::decode(&decode(sig)?).map_err(|_| "Invalid installer signature")?;
    if !sig
        .trusted_comment()
        .ends_with(&format!("\tfile:{name}\tversion:{v}"))
    {
        return Err("Mismatched installer name or version".into());
    }
    Ok(sig)
}
pub(super) fn key() -> Result<PublicKey, String> {
    let data = option_env!("ASHKEEPER_UPDATE_PUBLIC_KEY").unwrap_or("");
    PublicKey::decode(&decode(data.as_bytes())?).map_err(|_| "Missing update key".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn verifies_tauri_signature_and_version() {
        let pk=PublicKey::decode(&decode(b"dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEI5RkFDOEY4QUY1NkQ1QTIKUldTaTFWYXYrTWo2dWJaUGtCNWlsWGVZY1pRQlI0Qm1ZUlk1aWlRUzAvZXU5QUVPOUZFYXprSW0K").unwrap()).unwrap();
        let data=b"dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVTaTFWYXYrTWo2dVRPOC8wTjl5NW5qMHZYZXdxRnVkZVg0bisvTXcxZEhhYzFlRGFnRGhMNGRwNG9rTFV2aThrSlB3NTdwVkk0WFl3WDAwVFlVNE9aNnV3OEI2cXJXT3drPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk3OTY0NjgzCWZpbGU6QXNoa2VlcGVyXzkuMC4wX2FhcmNoNjQuZG1nCXZlcnNpb246OS4wLjAKWVFzQ3o1dXhGdmlTaFU1NitnWlcvd3hHMFZIZkNwRURQWjRVUGVTK1UxR3dyY3htRFBLK0hrTmc5QmhBOGF1SXk2UHBBcmN1eEpRZElPbVY4cmpSRGc9PQo=";
        let name = "Ashkeeper_9.0.0_aarch64.dmg";
        let sig = signed(data, name, "9.0.0").unwrap();
        for (bytes, ok) in [("example\n", true), ("other", false)] {
            let mut v = pk.verify_stream(&sig).unwrap();
            v.update(bytes.as_bytes());
            assert_eq!(v.finalize().is_ok(), ok);
        }
        assert!(signed(data, name, "10.0.0").is_err());
        assert!(signed(data, "other", "9.0.0").is_err());
        assert!(version("1.0.0/../file").is_err());
        assert!(version("0.100.0").unwrap() > version("0.99.0").unwrap());
    }
}
