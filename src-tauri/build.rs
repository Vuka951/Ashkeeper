fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=src/ocr.m");
        println!("cargo:rerun-if-changed=src/sound.m");
        println!("cargo:rustc-link-lib=framework=SoundAnalysis");
        println!("cargo:rerun-if-changed=src/window_review.m");
        println!("cargo:rustc-link-lib=framework=ApplicationServices");
        println!("cargo:rustc-link-lib=framework=AppKit");
        cc::Build::new()
            .file("src/window_review.m")
            .file("src/sound.m")
            .file("src/ocr.m")
            .flag("-fobjc-arc")
            .compile("ash_ocr");
        println!("cargo:rustc-link-lib=framework=Vision");
        for lib in ["CoreImage", "CoreGraphics", "CoreVideo"] {
            println!("cargo:rustc-link-lib=framework={lib}");
        }
        println!("cargo:rustc-link-lib=framework=Foundation");
    }
    tauri_build::build()
}
