import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { availableParallelism } from "node:os";

const windows = process.platform === "win32";
const target = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(
  /^host: (\S+)/m,
)[1];
const engines = [
  [
    "llama.cpp",
    "v1.1.1",
    "fc070bab744397dba8bff7caf1b14346ff6305418da6a456ac5b74e293e4ed7b",
    "llama-server",
    "-DLLAMA_BUILD_UI=OFF -DLLAMA_USE_PREBUILT_UI=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_APP=OFF -DLLAMA_SUBPROCESS=OFF",
    [
      "licenses/LICENSE-jsonhpp",
      "vendor/cpp-httplib/LICENSE",
      "vendor/hash/rotate-bits/LICENSE.md",
      "vendor/hash/sha256/LICENSE",
      "vendor/hash/xxhash/LICENSE",
    ],
  ],
  [
    "whisper.cpp",
    "v1.9.6",
    "7ab15dc88022d2425ad94dcffd8abbf1b6d7018089b4e48d6b40780738e0b445",
    "whisper-cli",
    "-DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF",
    [],
  ],
  [
    "stable-diffusion.cpp",
    "master-1254-25168e5",
    "97c15c843509883b5b7097850fd0f0ec02df1bacb8c2963907193e36f57ef0f5",
    "sd-cli",
    "-DSD_SERVER_BUILD_FRONTEND=OFF -DSD_WEBP=OFF -DSD_WEBM=OFF -DSD_OPENSSL=OFF -DSD_BUILD_SHARED_LIBS=OFF -DSD_BUILD_SHARED_GGML_LIB=OFF",
    [
      "ggml/LICENSE",
      "thirdparty/LICENSE.darts_clone.txt",
      "thirdparty/oniguruma/COPYING",
      "thirdparty/utf8proc/LICENSE.md",
    ],
  ],
];
function run(cmd, args) {
  execFileSync(cmd, args, { stdio: "inherit" });
}
const runtime = resolve("src-tauri/runtime");
mkdirSync(runtime, { recursive: true });
const notices = [];
function extract(archive, url, sha, src) {
  if (!existsSync(archive))
    run(windows ? "curl.exe" : "curl", [
      "-fsSL",
      "--retry",
      "3",
      "--proto",
      "=https",
      "-o",
      archive,
      url,
    ]);
  if (createHash("sha256").update(readFileSync(archive)).digest("hex") !== sha)
    throw Error("Source verification failed for " + archive);
  mkdirSync(src, { recursive: true });
  run("tar", ["-xzf", archive, "--strip-components=1", "-C", src]);
}
for (const [repo, tag, sha, tool, flags, licenses] of engines) {
  const root = resolve("src-tauri/target/engines", repo + "-" + tag);
  mkdirSync(root, { recursive: true });
  const src = join(root, "src");
  const diffusion = tool === "sd-cli";
  const owner = diffusion ? "leejet" : "ggml-org";
  extract(
    join(root, "source.tar.gz"),
    "https://codeload.github.com/" +
      owner +
      "/" +
      repo +
      "/tar.gz/refs/tags/" +
      tag,
    sha,
    src,
  );
  if (diffusion) {
    // GitHub source archives omit submodules. Match the GGML commit from this release.
    extract(
      join(root, "ggml.tar.gz"),
      "https://codeload.github.com/leejet/ggml/tar.gz/5db9ef67837ac4595b7d1470ef8070bf6c69b0f3",
      "9b750f9b93c1ff1e56f5d0d02a96d6800f8508601e53404b30d16f99e1b0f9f2",
      join(src, "ggml"),
    );
  }
  const build = join(root, "build");
  const extra = windows
    ? [
        "-DCMAKE_POLICY_DEFAULT_CMP0091=NEW",
        "-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded",
      ]
    : [];
  if (process.platform === "darwin") {
    if (diffusion) extra.push("-DSD_METAL=ON");
    const sdk = execFileSync("xcrun", ["--show-sdk-path"], {
      encoding: "utf8",
    }).trim();
    extra.push("-DCMAKE_OSX_SYSROOT=" + sdk);
    if (existsSync(join(sdk, "usr/include/c++/v1/array")))
      extra.push(
        "-DCMAKE_CXX_FLAGS=-nostdinc++ -isystem " + sdk + "/usr/include/c++/v1",
        ...(diffusion
          ? [
              "-DCMAKE_OBJCXX_FLAGS=-nostdinc++ -isystem " +
                sdk +
                "/usr/include/c++/v1",
            ]
          : []),
      );
  }
  run("cmake", [
    "-S",
    src,
    "-B",
    build,
    ..."-DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_METAL_EMBED_LIBRARY=ON -DGGML_BLAS=OFF".split(
      " ",
    ),
    ...flags.split(" "),
    ...extra,
  ]);
  run("cmake", [
    "--build",
    build,
    "--config",
    "Release",
    "--target",
    tool,
    "--parallel",
    String(Math.min(diffusion ? 3 : 4, availableParallelism())),
  ]);
  const ext = windows ? ".exe" : "";
  const dest = join(runtime, "ashkeeper-" + tool + "-" + target + ext);
  copyFileSync(join(build, "bin", windows ? "Release" : "", tool + ext), dest);
  chmodSync(dest, 0o755);
  run(dest, [tool === "llama-server" ? "--version" : "--help"]);
  notices.push(
    repo + " " + tag,
    ...["LICENSE", ...licenses].map((path) =>
      readFileSync(join(src, path), "utf8"),
    ),
  );
}
writeFileSync(join(runtime, "Engines.txt"), notices.join("\n\n"));
