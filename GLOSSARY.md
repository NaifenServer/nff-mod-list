# nff-mod-list

A multi-server Minecraft mod directory displaying all installed mods across hosted servers with bilingual (`zh-CN` primary, English secondary) names, side requirements, and quick-jump external links.

## Language

**Server**:
A managed Minecraft server instance with its own mod loader, Minecraft version, optional server address, and installed mod list.
_Avoid_: Instance, node, host

**Host**:
The Windows Server machine running one or more managed Minecraft servers.
_Avoid_: Server (when referring to the physical or OS machine), box

**Mod**:
A distinct Minecraft modification identified across servers, carrying canonical bilingual display names (`zh-CN` primary, English secondary), metadata, and external catalog links.
_Avoid_: Plugin (unless explicitly referring to server-only plugin platforms), jar

**Installed Mod**:
A specific mod file version present in a given Server's `mods/` directory.
_Avoid_: Mod entry, file row

**Side Requirement**:
The execution-side classification of a Mod indicating whether it is required on the server only, required on both client and server, optional on the client, client-only, or unknown.
_Avoid_: Environment tag, side flag

**Raw Inventory**:
The minimal snapshot of installed mod files collected from the Host before external metadata lookup.
_Avoid_: Dump, export

**Enrichment**:
The off-host process of resolving a Raw Inventory into bilingual names, icons, descriptions, categories, Side Requirements, and external links (Modrinth, CurseForge, mcmod.cn).
_Avoid_: Scraping, sync

**Published Catalog**:
The enriched, read-only multi-server mod dataset served to the web UI.
_Avoid_: Database, manifest

**Mod Override**:
A human-authored record specifying canonical names, description, icon, categories, Side Requirement, or external links for a Mod, taking precedence over automatic Enrichment.
_Avoid_: Patch, hotfix

**Community Index**:
A pre-compiled lookup catalog mapping Mod identifiers to Simplified Chinese names and `mcmod.cn` entries without live scraping.
_Avoid_: Scraper cache, dump
