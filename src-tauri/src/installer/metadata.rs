use super::{key, target, version};
use serde::Serialize;
use serde_json::Value;

#[derive(Serialize)]
pub struct Release {
    version: String,
    // Eligibility for the manual download. The bytes are verified separately.
    signed: bool,
}

pub fn release_info(body: &Value) -> Result<Release, String> {
    if ["draft", "prerelease"]
        .iter()
        .any(|field| body.get(field).is_some_and(|value| value != false))
    {
        return Err("Choose a published stable release.".into());
    }
    let tag = body["tag_name"].as_str().ok_or("Missing release tag")?;
    let release = tag.strip_prefix('v').unwrap_or(tag);
    version(release).map_err(|_| "Unrecognised release version")?;
    Ok(Release {
        version: release.to_owned(),
        signed: tag.starts_with('v')
            && target()
                .is_some_and(|suffix| has_pair(body, &format!("Ashkeeper_{release}{suffix}")))
            && key().is_ok(),
    })
}

fn has_pair(body: &Value, installer: &str) -> bool {
    let Some(assets) = body["assets"].as_array() else {
        return false;
    };
    let ready = |name: &str, limit: u64| {
        assets.iter().any(|a| {
            a["name"] == name
                && a["state"] == "uploaded"
                && a["size"]
                    .as_u64()
                    .is_some_and(|size| size > 0 && size <= limit)
        })
    };
    ready(installer, 2 * 1024 * 1024 * 1024) && ready(&format!("{installer}.sig"), 8192)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn only_published_stable_releases() {
        for field in ["draft", "prerelease"] {
            for value in [json!(true), json!("false"), json!(null)] {
                let mut body = json!({"tag_name":"v0.160.0"});
                body[field] = value;
                assert!(release_info(&body).is_err());
            }
        }
        assert!(
            release_info(&json!({"tag_name":"v0.160.0","draft":false,"prerelease":false})).is_ok()
        );
    }
    #[test]
    fn exact_tags_and_paired_assets() {
        for tag in ["v0.98.00", "vv0.98.0", "v+1.0.0", "v1.0.0-rc", "v1/2.0"] {
            assert!(release_info(&json!({"tag_name":tag})).is_err());
        }
        let info = release_info(&json!({"tag_name":"v0.98.0"})).unwrap();
        assert_eq!(info.version, "0.98.0");
        assert!(!info.signed);
        let file = "Ashkeeper_0.98.0_amd64.deb";
        let mut body = json!({"assets":[{"state":"uploaded","size":1000,"name":file},{"state":"uploaded","size":500,"name":format!("{file}.sig")}]});
        assert!(has_pair(&body, file));
        assert!(!has_pair(&body, "Ashkeeper_0.98.0_aarch64.dmg"));
        body["assets"][1]["size"] = json!(8193);
        assert!(!has_pair(&body, file));
        body["assets"][1]["size"] = json!(100);
        body["assets"][0]["state"] = json!("starter");
        assert!(!has_pair(&body, file));
    }
}
