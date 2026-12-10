# Research: Cross-Loader JAR Metadata Formats, CurseForge Murmur2 Fingerprinting, and Minimal Windows Server Scanning

**Date:** 2026-12-10
**Related Issue:** [02-research-jar-metadata-and-windows-exporter.md](../tix/TIX-0001-nff-mod-list/issues/02-research-jar-metadata-and-windows-exporter.md)

---

## 1. Mod Metadata Embedded Inside `.jar` Files

Minecraft mod and plugin `.jar` archives are standard ZIP containers that embed loader-specific metadata files at well-known internal paths. A read-only scanner can inspect only these entries (plus `META-INF/MANIFEST.MF` when needed) without extracting the archive.

### 1.1 Fabric (`fabric.mod.json`)

- **Archive path:** `fabric.mod.json` (JAR root) ([Fabric Wiki: fabric.mod.json specification](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec); [Fabric Docs: fabric.mod.json](https://docs.fabricmc.net/develop/loader/fabric-mod-json)).
- **Format:** JSON.

| Field | Requirement | Type / Values | Notes |
| --- | --- | --- | --- |
| `schemaVersion` | Mandatory | Integer (`1`) | Must be `1` for Fabric Loader 0.4.0+; if omitted, older loaders assume `0` ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |
| `id` | Mandatory | String | Unique identifier; lowercase Latin letters, digits, and `_`, length 2–64 ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |
| `version` | Mandatory | String | Mod version, typically Semantic Versioning 2.0.0 ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |
| `name` | Optional (recommended) | String | Human-readable display name ([Fabric Docs](https://docs.fabricmc.net/develop/loader/fabric-mod-json)). |
| `description` | Optional | String | Human-readable summary of the mod ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |
| `icon` | Optional | String or Object | Single path to a PNG inside the JAR (e.g., `assets/examplemod/icon.png`), or an object mapping pixel widths to PNG paths; square power-of-two dimensions (e.g., 128×128) are recommended ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |
| `environment` | Optional | String (`"*"`, `"client"`, `"server"`) | Defaults to `"*"` (runs on both client and dedicated server). `"client"` restricts loading to the physical client; `"server"` restricts loading to dedicated servers (excluded from client singleplayer/LAN) ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |
| `entrypoints` | Optional | Object | Maps `"main"`, `"client"`, and `"server"` to initializer classes/objects ([Fabric Wiki](https://wiki.fabricmc.net/documentation:fabric_mod_json_spec)). |

---

### 1.2 NeoForge (`META-INF/neoforge.mods.toml`)

- **Archive path:** `META-INF/neoforge.mods.toml` starting with NeoForge for Minecraft 1.20.5+ (renamed from `META-INF/mods.toml` used in NeoForge 1.20.2–1.20.4 to distinguish NeoForge mods from Forge mods) ([NeoForged News](https://neoforged.net/); [NeoForged Docs: Mod Files](https://docs.neoforged.net/docs/gettingstarted/modfiles/)).
- **Format:** TOML.

| Field / Table | Location | Type / Values | Notes |
| --- | --- | --- | --- |
| `modId` | `[[mods]]` | String | Required unique mod identifier matching `@Mod` ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)). |
| `displayName` | `[[mods]]` | String | Human-readable display name ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)). |
| `version` | `[[mods]]` | String | Mod version; frequently `${file.jarVersion}` or Gradle-substituted `${mod_version}` ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)). |
| `description` | `[[mods]]` | String | Multi-line TOML string (`'''...'''`) describing the mod ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)). |
| `logoFile` | `[[mods]]` | String | Path to icon/logo image inside the JAR ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)). |
| `[[dependencies.<modId>]]` `side` | Dependency table | `"BOTH"` (default), `"CLIENT"`, `"SERVER"` | Physical side where the dependency must be present ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)). |
| `clientSideOnly` | Top-level (1.20.4 era) | Boolean (`true` / `false`) | Supported in NeoForge 1.20.4 to skip loading on dedicated servers; removed in NeoForge 1.21+ in favor of `@Mod(value = "...", dist = Dist.CLIENT)` in Java bytecode/annotations ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/); [NeoForged News](https://neoforged.net/)). |
| `displayTest` | `[[mods]]` (1.20.4–1.20.x) | `"MATCH_VERSION"` (default), `"IGNORE_ALL_VERSION"`, `"IGNORE_SERVER_VERSION"`, `"NONE"` | Controls client/server version mismatch checks; legacy `displayTest` / `IExtensionPoint.DisplayTest` mechanisms were deprecated and removed by NeoForge 1.21+ in favor of payload/network registration and `@Mod(..., dist = ...)` ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/); [NeoForged News](https://neoforged.net/)). |

**Scanner takeaway for NeoForge:** Because NeoForge 1.21+ moved client-only declarations out of `neoforge.mods.toml` onto `@Mod(..., dist = Dist.CLIENT)` annotations, a TOML-only scanner can accurately read `modId`, `displayName`, `version`, `description`, and `[[dependencies.<modId>]]`, and can inspect `clientSideOnly` / `displayTest` for 1.20.4–1.20.x JARs, but cannot reliably detect client-only NeoForge 1.21+ mods from TOML alone unless paired with class/annotation inspection or external registry metadata (Modrinth/CurseForge).

---

### 1.3 Forge (`META-INF/mods.toml`)

- **Archive path:** `META-INF/mods.toml` ([Forge Docs: Structuring Your Mod](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)).
- **Format:** TOML.

| Field / Table | Location | Type / Values | Notes |
| --- | --- | --- | --- |
| `modLoader` / `loaderVersion` | Top-level | String | `"javafml"` and Maven version range (e.g., `"[52,)"`) ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `license` | Top-level | String | Mandatory license field in Forge `mods.toml` ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `clientSideOnly` | Top-level | Boolean | Present in some Forge 1.20.x builds to prevent dedicated-server loading; removed in newer Forge releases in favor of `DistExecutor` / safe sided loading ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `modId` | `[[mods]]` | String | Unique mod ID matching `@Mod` ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `displayName` | `[[mods]]` | String | Human-readable display name ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `version` | `[[mods]]` | String | Mod version or `${file.jarVersion}` ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `description` | `[[mods]]` | String | Mod description (`'''...'''`) ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `displayTest` | `[[mods]]` | `"MATCH_VERSION"` (default), `"IGNORE_SERVER_VERSION"`, `"IGNORE_ALL_VERSION"`, `"NONE"` | `"IGNORE_SERVER_VERSION"` allows vanilla/unmodded clients to join servers running server-only mods; `"IGNORE_ALL_VERSION"` suppresses mismatch warnings on both sides; `"NONE"` delegates to programmatic `IExtensionPoint.DisplayTest` ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |
| `[[dependencies.<modId>]]` `side` | Dependency table | `"BOTH"`, `"CLIENT"`, `"SERVER"` | Side where the dependency is required when `mandatory=true` ([Forge Docs](https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/)). |

#### Version Placeholder Quirks (`${file.jarVersion}` and `${version}`)

1. **`${file.jarVersion}`:** In both Forge and NeoForge, `version = "${file.jarVersion}"` is not expanded by Gradle; it is substituted at runtime by FML from the `Implementation-Version` attribute in `META-INF/MANIFEST.MF` inside the `.jar` ([NeoForged Docs](https://docs.neoforged.net/docs/gettingstarted/modfiles/)).
   - If `Implementation-Version` is missing from `META-INF/MANIFEST.MF`, `${file.jarVersion}` resolves to `""` (or `0.0NONE` / `NONE` when running unjarred in an IDE workspace).
   - **Scanner requirement:** Whenever `version` in `mods.toml` or `neoforge.mods.toml` equals `${file.jarVersion}`, the scanner **must** also read `META-INF/MANIFEST.MF` from the `.jar` and extract `Implementation-Version`.
2. **`${version}` / `${mod_version}`:** These are Gradle `processResources` template tokens. A properly built release JAR already has them expanded, but malformed or unprocessed JARs may still contain literal `${version}`; scanners should handle unresolved `${...}` placeholders gracefully (e.g., fall back to `MANIFEST.MF` `Implementation-Version` or filename/registry lookup).

---

### 1.4 Quilt (`quilt.mod.json`)

- **Archive path:** `quilt.mod.json` (JAR root) ([Quilt RFC-0002](https://github.com/QuiltMC/rfcs/blob/main/specification/0002-quilt.mod.json.md); [Quilt JSON Schemas](https://raw.githubusercontent.com/QuiltMC/quilt-json-schemas/main/quilt.mod.json/schemas/main.json)).
- **Format:** JSON.

| Field | Path | Type / Values | Notes |
| --- | --- | --- | --- |
| `schema_version` | Root | Integer (`1`) | Snake case (`schema_version`), unlike Fabric's `schemaVersion` ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |
| `id` | `quilt_loader.id` | String | Unique mod identifier ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |
| `group` | `quilt_loader.group` | String | Maven group ID ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |
| `version` | `quilt_loader.version` | String | Mod version ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |
| `name` | `quilt_loader.metadata.name` | String | Display name inside `quilt_loader.metadata` ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |
| `description` | `quilt_loader.metadata.description` | String | Mod summary ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |
| `icon` | `quilt_loader.metadata.icon` | String or Object | Path to square PNG or size-to-path map ([Quilt Template Mod](https://github.com/QuiltMC/quilt-template-mod)). |

#### Environment / Side Declaration Nuance in Quilt

Primary-source verification against [`QuiltMC/quilt-json-schemas`](https://github.com/QuiltMC/quilt-json-schemas) and [`QuiltMC/rfcs` (RFC-0002)](https://github.com/QuiltMC/rfcs/blob/main/specification/0002-quilt.mod.json.md) shows an important difference from Fabric:

- **No `minecraft.environment` schema in `quilt-json-schemas`:** There is no `minecraft.json` schema and no `dedicated_server` property in `quilt.mod.json/schemas/main.json` ([Quilt JSON Schemas](https://github.com/QuiltMC/quilt-json-schemas)).
- **How Quilt expresses sides:**
  1. **Sided entrypoints** under `quilt_loader.entrypoints`: `init` (common), `client_init` (client-only), and `server_init` (dedicated server-only).
  2. **Sided mixin declarations** in `mixin`: entries may be `{ "config": "...", "environment": "client" | "server" }` ([QuiltMC Docs](https://quiltmc.org/)).
  3. **Fabric compatibility layer:** Quilt Loader natively loads Fabric mods and respects `fabric.mod.json` `environment` (`"*"`, `"client"`, `"server"`).
- **Scanner takeaway:** Infer side from `quilt_loader.entrypoints` (`client_init` vs `server_init` vs `init`) and `mixin[].environment`, while defensively accepting `"environment"` (at `quilt_loader.environment`, root, or `minecraft.environment`) if encountered in non-standard or draft manifests, normalizing `"dedicated_server"`/`"server"` → server-only.

---

### 1.5 Bukkit / Spigot / Paper (`plugin.yml`, `paper-plugin.yml`)

Plugins for Bukkit, Spigot, and Paper servers are **always server-only** (there is no client-side plugin loader) ([PaperMC Docs: plugin.yml](https://docs.papermc.io/paper/dev/plugin-yml); [PaperMC Docs: Paper plugins](https://docs.papermc.io/paper/dev/paper-plugins)).

| File | Archive Path | Required / Core Fields | Side |
| --- | --- | --- | --- |
| `plugin.yml` (Bukkit/Spigot/Paper) | `plugin.yml` (JAR root) | `name`, `version`, `main` (required); `description`, `api-version`, `author`/`authors`, `depend` (optional) ([PaperMC plugin.yml Docs](https://docs.papermc.io/paper/dev/plugin-yml)) | Always `"server"` |
| `paper-plugin.yml` (Paper) | `paper-plugin.yml` (JAR root) | `name`, `version`, `main`, `api-version`, `description`, plus Paper-specific `bootstrapper`, `loader`, and structured `dependencies` (`bootstrap` / `server`) ([PaperMC Paper plugins Docs](https://docs.papermc.io/paper/dev/paper-plugins)) | Always `"server"` |

*(Note: Some hybrid Paper plugins ship both `paper-plugin.yml` and `plugin.yml`; prefer `paper-plugin.yml` if present and fall back to `plugin.yml`.)*

---

## 2. Exact CurseForge Murmur2 Fingerprint Algorithm

CurseForge identifies local mod `.jar` files via `POST /v1/fingerprints/{gameId}` ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/)). Rather than hashing raw bytes with a cryptographic hash, CurseForge uses a custom **whitespace-stripped 32-bit MurmurHash2** variant so minor whitespace/packaging differences do not alter the fingerprint.

### 2.1 Algorithm Specification

Verified across reverse-engineered CurseForge client behavior and standard open-source implementations ([`packwiz/curseforge/murmur2`](https://github.com/packwiz/packwiz), [`meza/curseforge-fingerprint`](https://github.com/meza/curseforge-fingerprint), [`arschedev/cf-fingerprint`](https://github.com/arschedev/cf-fingerprint)):

1. **Whitespace byte filtering:** Skip every byte equal to:
   - `9` (`0x09`, `\t` horizontal tab)
   - `10` (`0x0A`, `\n` line feed)
   - `13` (`0x0D`, `\r` carriage return)
   - `32` (`0x20`, `' '` ASCII space)
2. **Constants (32-bit unsigned arithmetic, modulo $2^{32}$):**
   - `seed = 1` (`uint32`)
   - `m = 0x5bd1e995` (`1540483477` decimal, `uint32`)
   - `r = 24`
3. **Pass 1 — Normalized length:** Count `normalizedLen` = total number of bytes in the file not in `{9, 10, 13, 32}`.
4. **Initialize state:**
   - `h = uint32(1 ^ normalizedLen)`
   - `chunk = 0`, `shift = 0`
5. **Pass 2 — Stream non-whitespace bytes (little-endian 4-byte chunks):**
   For each byte `b` in the file not in `{9, 10, 13, 32}`:
   - `chunk |= uint32(b) << shift`
   - `shift += 8`
   - When `shift == 32`:
     - `k = uint32(chunk * m)`
     - `k ^= k >> 24` *(logical unsigned right shift)*
     - `k = uint32(k * m)`
     - `h = uint32(h * m) ^ k`
     - `chunk = 0`, `shift = 0`
6. **Tail (1–3 remaining bytes, `shift > 0`):**
   - `h = uint32((h ^ chunk) * m)`
   *(Because `chunk` packs bytes 0, 1, 2 at bit offsets 0, 8, 16, `h ^ chunk` is algebraically identical to the standard MurmurHash2 switch-case tail XORs.)*
7. **Finalization avalanche:**
   - `h ^= h >> 13` *(logical unsigned right shift)*
   - `h = uint32(h * m)`
   - `h ^= h >> 15` *(logical unsigned right shift)*
8. **Return value:** Unsigned 32-bit integer `h` (`0` to `4294967295`), transmitted in the CurseForge API JSON `"fingerprints"` array as an integer (`int64` in API schema to hold full `uint32` range without sign overflow) ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/)).

### 2.2 Critical Language/Runtime Pitfall (PowerShell)

PowerShell 2.0+ evaluates integer arithmetic using signed 64-bit `Int64` (and treats unsigned 32-bit overflow awkwardly or throws if forced into `Int32`/`UInt32` checked contexts), and `0x5bd1e995` (`1540483477`) produces 64-bit values when multiplied without truncation ([Microsoft Learn: About Arithmetic Operators](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_arithmetic_operators)). Pure PowerShell must mask every multiplication with `-band 0xFFFFFFFF` using `[uint64]`, and an interpreted byte-by-byte loop over tens or hundreds of megabytes of mod JARs is orders of magnitude slower than compiled code.

---

## 3. Minimal-Resource Windows Server Scheduled Task Implementations

Target workload: periodically scan multiple Minecraft server `mods/` (and `plugins/`) directories on Windows Server via Task Scheduler, reading only metadata entries inside `.jar` files plus computing SHA-512 (for Modrinth lookups) and CurseForge Murmur2 fingerprints, with negligible CPU/RAM impact on running game servers.

### 3.1 Built-in ZIP & Hash Mechanics

In .NET (`System.IO.Compression.ZipFile.OpenRead`), opening a local file path uses a seekable `FileStream`, reading only the **ZIP Central Directory** at the end of the archive rather than buffering or unpacking the entire `.jar` into memory ([Microsoft Learn: ZipFile.OpenRead](https://learn.microsoft.com/en-us/dotnet/api/system.io.compression.zipfile.openread); [Microsoft Learn: ZipArchive](https://learn.microsoft.com/en-us/dotnet/api/system.io.compression.ziparchive)). Calling `GetEntry(name).Open()` decompresses only the matched metadata file (typically a few kilobytes). The same single-entry Central Directory behavior applies to Go's `archive/zip.OpenReader` and Rust's `zip::ZipArchive`.

### 3.2 Option Comparison

| Dimension | Windows PowerShell 5.1 (`powershell.exe`) | PowerShell 7 (`pwsh.exe`) | C# NativeAOT (.NET 8/9+) | Go (`archive/zip`, `crypto/sha512`) | Rust (`zip`, `sha2`) |
| --- | --- | --- | --- | --- | --- |
| **Runtime / Deployment on Windows Server** | **Preinstalled** on Windows Server 2016+ (.NET Framework 4.8) ([Microsoft Learn](https://learn.microsoft.com/en-us/powershell/scripting/windows-powershell/install/windows-powershell)). Zero install. | Separate MSI or ZIP install alongside PS 5.1 ([Microsoft Learn](https://learn.microsoft.com/en-us/powershell/scripting/install/installing-powershell-on-windows)). | Single self-contained `.exe` (~8.5–20 MB depending on features) ([Microsoft Learn: Native AOT](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/)). Zero runtime install. | Single static `.exe` (~2–6 MB). Zero runtime install. | Single static `.exe` (~1–3 MB). Zero runtime install. |
| **Baseline / Peak RAM** | ~40–60 MB baseline; ~80–150+ MB peak during ZIP/pipeline work. | ~20–40 MB baseline; ~40–90 MB peak (modern .NET Core GC). | ~3–8 MB baseline; ~8–20 MB peak (no JIT engine in memory) ([Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/)). | ~2–10 MB baseline; ~5–15 MB peak. | ~0.3–2 MB baseline; ~1–4 MB peak (no GC). |
| **Startup & CPU Cost** | High startup; pure PS Murmur2 byte loop is very slow. `Add-Type` C# makes Murmur2 fast, **but** spawns `csc.exe` on every scheduled task run, writes temp `.cs`/`.dll` to `%TEMP%`, and adds ~1–2s compile overhead. | Lower startup than 5.1; same `Add-Type` / `csc.exe` overhead if compiling inline C# per run. | Instant native startup; `unchecked` uint32 Murmur2 and `SHA512` run at native speed without `csc.exe`. | Instant native startup; native `uint32` wraparound arithmetic (`hash.Hash32`) and hardware-accelerated `SHA512`. | Instant native startup; `wrapping_mul` / `wrapping_add` Murmur2 and `sha2` crate at peak native speed. |
| **Security Policy Compatibility (AppLocker / WDAC / CLM)** | **Fragile if using `Add-Type`:** Constrained Language Mode (CLM) explicitly blocks `Add-Type`, and AppLocker often blocks `csc.exe` / temp DLL loads ([Microsoft Learn: Constrained Language Mode](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_language_modes)). | Same CLM / `Add-Type` restriction if AppLocker/WDAC is active. | High: single signed/allow-listed `.exe`, no temp files or runtime compilation. | High: single signed/allow-listed `.exe`, no temp files or runtime compilation. | High: single signed/allow-listed `.exe`, no temp files or runtime compilation. |
| **Maintainability** | High for sysadmins (plain-text `.ps1` editable directly on the server), **except** TOML parsing (no built-in TOML parser in PS 5.1/7) and Murmur2 masking add brittle script logic. | Same as PS 5.1 (plain-text `.ps1`, still lacks built-in TOML parser). | Medium: requires .NET SDK build pipeline; native `ZipFile` + TOML library (e.g., `Tomlyn`) + `System.Text.Json`. | High for developers: stdlib `archive/zip`, `crypto/sha512`, `encoding/json`, plus mature TOML (`BurntSushi/toml` or `pelletier/go-toml`); easy `GOOS=windows` cross-compilation. | Medium-High for developers: `zip`, `sha2`, `serde_json`, `toml`; easy cross-compilation, strictest memory control. |

### 3.3 Assessment & Recommendation

1. **Avoid pure PowerShell for Murmur2 + TOML scanning:**
   - PowerShell 5.1 lacks both a native TOML parser (needed for `mods.toml` / `neoforge.mods.toml`) and fast unchecked 32-bit unsigned integer arithmetic.
   - Using `Add-Type` in PowerShell 5.1/7 to compile C# Murmur2 on every scheduled task invocation incurs `csc.exe` startup/disk overhead and fails under AppLocker/WDAC Constrained Language Mode.
2. **Recommended approach — Tiny Compiled Binary (Go or Rust, or C# NativeAOT):**
   - **Go** offers the best balance of **minimal footprint** (~5–15 MB RAM, instant startup, zero dependencies on Windows Server), **trivial cross-compilation** (`GOOS=windows GOARCH=amd64 go build`), and **clean standard-library support** for ZIP central-directory reads (`archive/zip`), `crypto/sha512`, `encoding/json`, and `hash.Hash32` Murmur2, plus mature TOML/YAML parsers.
   - **Rust** achieves an even smaller footprint (~1–4 MB peak RAM, no GC), ideal if absolute minimum memory is required.
   - **C# NativeAOT (.NET 8/9+)** is a strong alternative if the team prefers `.NET`'s `ZipFile.OpenRead` and `SHA512` APIs while keeping single-binary deployment and ~8–20 MB RAM.
   - **Incremental caching optimization:** Regardless of binary choice, storing `(file_path, file_size, mtime_utc)` → `(sha512, murmur2, parsed_metadata)` in a tiny local state file allows subsequent scheduled-task runs to skip unchanged `.jar` files completely, reducing steady-state scan CPU/I/O to near zero.
   - **PowerShell 5.1 wrapper role:** Use a minimal built-in PowerShell 5.1 (or Task Scheduler) wrapper only if needed to discover server directories and invoke the single static `.exe` at `BelowNormal` / low I/O priority.

---

## References

- FabricMC Wiki — `fabric.mod.json` Specification: https://wiki.fabricmc.net/documentation:fabric_mod_json_spec
- FabricMC Documentation — `fabric.mod.json`: https://docs.fabricmc.net/develop/loader/fabric-mod-json
- NeoForged Documentation — Mod Files (`neoforge.mods.toml`): https://docs.neoforged.net/docs/gettingstarted/modfiles/
- NeoForged Official Site / Blog (1.20.5 / 1.21 migration notes): https://neoforged.net/
- Minecraft Forge Documentation — Structuring Your Mod (`mods.toml`): https://docs.minecraftforge.net/en/latest/gettingstarted/structuring/
- QuiltMC RFC-0002 — `quilt.mod.json` Specification: https://github.com/QuiltMC/rfcs/blob/main/specification/0002-quilt.mod.json.md
- QuiltMC — `quilt-json-schemas`: https://github.com/QuiltMC/quilt-json-schemas
- QuiltMC — `quilt-template-mod`: https://github.com/QuiltMC/quilt-template-mod
- PaperMC Documentation — `plugin.yml`: https://docs.papermc.io/paper/dev/plugin-yml
- PaperMC Documentation — Paper Plugins (`paper-plugin.yml`): https://docs.papermc.io/paper/dev/paper-plugins
- CurseForge for Studios REST API — Fingerprints (`POST /v1/fingerprints/{gameId}`): https://docs.curseforge.com/rest-api/
- `packwiz` (`curseforge/murmur2` Go implementation): https://github.com/packwiz/packwiz
- `meza/curseforge-fingerprint` (CurseForge Murmur2 native binding): https://github.com/meza/curseforge-fingerprint
- `arschedev/cf-fingerprint` (CurseForge Murmur2 JS implementation): https://github.com/arschedev/cf-fingerprint
- Microsoft Learn — `ZipFile.OpenRead`: https://learn.microsoft.com/en-us/dotnet/api/system.io.compression.zipfile.openread
- Microsoft Learn — `ZipArchive`: https://learn.microsoft.com/en-us/dotnet/api/system.io.compression.ziparchive
- Microsoft Learn — Windows PowerShell Installation / Server Support: https://learn.microsoft.com/en-us/powershell/scripting/windows-powershell/install/windows-powershell
- Microsoft Learn — Installing PowerShell on Windows: https://learn.microsoft.com/en-us/powershell/scripting/install/installing-powershell-on-windows
- Microsoft Learn — PowerShell Arithmetic Operators (`Int64` promotion): https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_arithmetic_operators
- Microsoft Learn — PowerShell Constrained Language Mode: https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_language_modes
- Microsoft Learn — .NET Native AOT Deployment: https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/
