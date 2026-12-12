fn main() {
    println!("cargo:rerun-if-changed=src/models.json");
    let models = format!("const models = {}\n", include_str!("src/models.json"));
    if std::fs::read_to_string("ui/models.js").ok().as_ref() != Some(&models) {
        std::fs::write("ui/models.js", models).expect("write profiles");
    }
    println!("cargo:rerun-if-changed=bridge/dreame_models.json");
    let profiles = format!(
        "const dreameModels = {}\n",
        include_str!("bridge/dreame_models.json")
    );
    let file = std::path::Path::new("ui/dreame-models.js");
    if std::fs::read_to_string(file).ok().as_ref() != Some(&profiles) {
        std::fs::write(file, profiles).expect("write Dreamehome profiles");
    }
    println!("cargo:rerun-if-changed=src/profile.json");
    let file = std::path::Path::new("ui/catalog.js");
    let catalog = format!(
        "// Generated from src/profile.json\nconst catalog = {}\n",
        include_str!("src/profile.json")
    );
    if std::fs::read_to_string(file).ok().as_ref() != Some(&catalog) {
        std::fs::write(file, catalog).expect("write catalog");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        build_mac()
    }
    tauri_build::build();
}
fn build_mac() {
    println!("cargo:rerun-if-changed=src/Mac.swift");
    println!("cargo:rerun-if-changed=src/Bonjour.swift");
    let out = std::env::var("OUT_DIR").unwrap();
    let status = std::process::Command::new("xcrun")
        .args([
            "swiftc",
            "-parse-as-library",
            "-emit-object",
            "-O",
            "-swift-version",
            "5",
            "-target",
            "arm64-apple-macosx14.0",
            "-whole-module-optimization",
            "src/Bonjour.swift",
            "src/Mac.swift",
            "-o",
            &format!("{out}/Mac.o"),
        ])
        .status()
        .unwrap();
    assert!(status.success());
    println!("cargo:rustc-link-arg={out}/Mac.o");
    println!("cargo:rustc-link-search=native=/usr/lib/swift");
    for lib in [
        "AppKit",
        "Network",
        "Speech",
        "AVFoundation",
        "UserNotifications",
        "Foundation",
    ] {
        println!("cargo:rustc-link-lib=framework={lib}");
    }
}
