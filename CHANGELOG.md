# Changelog

All notable changes to this project. Format based on [Keep a Changelog](https://keepachangelog.com/).

## Fork notice (REA-AC)

REA-AC is a fork of [`mcp-reverse`](https://github.com/1llu50ry/mcp-reverse)
maintained at [`2k-cpu/REA-AC`](https://github.com/2k-cpu/REA-AC). Entries
below 5.0.1 describe upstream history and keep their original names
(`mcp-reverse`, `bin/mcp-reverse`) on purpose: they record what the project was
called at the time, not what it is called now.

### Changed (fork)
- **Package and CLI identity**: `mcp-reverse` -> `rea-ac` repo-wide. npm name
  `rea-ac`, `bin/rea-ac` key, entry point `bin/rea-ac.mjs`, Docker service and
  image `rea-ac`, `docker compose exec rea-ac rea-ac ...`.
- **Repository owner**: `1llu50ry` -> `2k-cpu` in `package.json`,
  `repository`/`homepage`/`bugs`, and docs.
- **Measured counts replace stale prose**: 57 RE/debug backends, 208 MCP tools
  (126 in-process), 4,256 skills (271 hand-written + 3,985 archived), 86
  agents, 163 subagents, 120 plugins, 152 prompts. Counts are read from
  `db/skills.db` and the `server.tool(` call sites, not estimated.

### Added (fork)
- **`src/toolchain.ts`**: 36 pinned toolchain entries forming the reproducible
  build contract, exposed as `toolchain_list`, `toolchain_get` and
  `toolchain_plan`, mirrored as `TOOLCHAIN.md`.
  Pinned: MSVC 14.51.36231, Windows SDK / WDK 10.0.26100.0, cmake 3.30.4,
  nmake, Ghidra 12.2 Public, IDA Pro 9.1 + Hex-Rays 9.1, Binary Ninja
  4.2.6060, RetDec 5.0, Frida 16.5.9, Unicorn 2.1.1, capstone 5.0.5, keystone
  0.9.2, capa 7.3.0, pefile 2024.8.26, yara 4.5.2, ProcMon 3.95, Process Hacker
  2.39, WinDbg 10.0.26100.1742, LiveKD 5.63, xperf/WPR 10.0.26100, mitmproxy
  11.0.0, Wireshark 4.4.2, Python 3.11.9, requests 2.32.3, dnspython 2.7.0,
  cryptography 43.0.3, wget2 2.1.0, curl 8.11.0, nmap 7.95, gobuster 3.6.0,
  openssl 3.4.0.
- **`tools/novmp` git submodule** at `can1357/NoVmp`, so the pin is a real
  gitlink and not a loose copy. Its own submodules resolve to
  `vtil-project/VTIL-Core@25861ca` and `can1357/linux-pe@30aae56`.
- **Version pins on the `BACKENDS` registry**: 15 pinned strings across 11
  backends, so `install[]`, `requires` and `notes` name the same versions the
  toolchain manifest does.

### NoVmp pin deviation
The requested NoVmp commit `b18c9ce` could not be verified. It is absent from
all 44 reachable `can1357/NoVmp` commits, from every NoVmp PR head, from
`vtil-project/VTIL-Core` and from `can1357/VTIL` (1,485 commits including PR
heads), and `vtil-project/VTIL-Compiler` returns repository-not-found. Rather
than pin a SHA that no clone can check out, the manifest pins **`6c23c9a`**,
the `can1357/NoVmp` default-branch HEAD, unchanged since 2021, and names the
VTIL dependency by its real name, `VTIL-Core`, because that is the submodule
NoVmp actually carries.

## [5.0.1] — 2026-10-29

Follow-up fixes + repo rename. The fat DB (`skills-full.db`) release
assets are still attached to the v5.0.0 tag — code-only release.

### Fixed
- **CI/CodeQL were failing on main** with 150+ `TS2591 Cannot find name 'node:fs/promises'` errors.
  `tsconfig.json` didn't declare `types: ["node"]` or an explicit `lib`,
  so tsc on the runner couldn't resolve node built-ins. Add both.
- **Node 20/22 can't run the DB layer**: `node:sqlite` is behind
  `--experimental-sqlite` on 22 and absent on 20. Bump the floor to
  Node 24 (`package.json#engines`, Dockerfile base image, every
  workflow's `node-version`).
- **`ERR_HTTP_HEADERS_SENT` on /metrics**: `attachObservabilityRoutes`
  installed a second `request` listener on the HTTP server, which
  raced with the inline handler and double-wrote the response.
  Replaced with a sync `observabilityHandler(req, res) → bool` the
  caller invokes inline. The old export remains as a shim with a
  `writableEnded` guard.
- **Duplicate `/metrics` endpoints** (one in `index.ts` with process
  stats, one in `observability.ts` with the Prometheus render) merged
  — the inline handler now serves both.
- **`mcp_tool_calls_total` was always zero**. `metrics.toolCall` was
  only called from HTTP middleware; the 208 tool handlers themselves
  were never timed. Wrap `server.tool` once at registration so every
  handler feeds the histogram automatically.

### Changed
- **Repo renamed** `mcp-gamehacking` → `mcp-reverse`. The project
  outgrew its original framing (malware triage, mobile RE, firmware,
  CTF/pwn are now first-class use cases alongside game hacking).
  Every git-tracked reference was replaced, including the CLI entry
  (`bin/mcp-reverse.mjs`), the systemd unit (`mcp-reverse.service`),
  Docker image name, package.json fields, and README banners in all
  three languages. SKILL.md bodies inside `db/skills.db` were
  rebuilt against the renamed content tree — 0 skills still carry
  the old name, 3,986 carry the new one.
- `src/skills-db.ts`: new `getSharedDb(path)` memoises a read-only
  SQLite handle instead of the previous open/close-per-tool-call
  pattern. Benchmark against the real 18 MiB DB on 100 FTS queries:
  2.17 ms/q → 1.11 ms/q (**2× faster**). `resetSharedDb()` is
  exported for the rare in-place rebuild path.
- `src/*`: fs imports normalised to the `node:` prefix across the
  four modules that still used the unprefixed form.

## [5.0.0] — 2026-10-28

Major release — four feature waves plus a weight-cut that takes the
on-disk project from 19 GiB working tree to ~3 GiB (and the npm package
down to a few MiB).

### Added
- **Wave 1 — host plugin build systems**: `.csproj` for ReClass.NET /
  dnSpy / ILSpy, `CMakeLists.txt` for x64dbg with bitness-aware
  `.dp64` / `.dp32` suffix, `plugins-side/install.ps1` + `install.sh`
  with host auto-detect, `.github/workflows/plugins.yml` (python
  `py_compile` + Lua `luac` + C# syntax + MSVC `/Zs`), mock bridge
  server + 7 integration tests, `docs/cookbook/` with 4 end-to-end
  recipes.
- **Wave 2 — dynamic analysis & symbols**: `plugins-side/frida/mcp_bridge.py`
  (standalone, 12 `frida_*` tools: attach/detach, inject JS, trace
  exports, dump/replace memory, enumerate modules). Native x86-64
  emulator (`emu_run` + `emu_decrypt_xor`), DWARFv4/v5 parser
  (`dwarf_parse`), MSF/PDB parser (`pdb_info`), FLIRT-light signatures
  (`sig_list` / `sig_match` / `sig_make` with 8 shipping sigs).
  Prometheus `/metrics` + live `/dashboard` HTML page.
- **Wave 3 — platform & distribution**: AArch64 emulator
  (`emu_arm64_run`), content-addressable decompile cache
  (`cache_stats` / `cache_clear`), large-output chunker
  (`chunk_fetch` / `chunk_list`), per-request trace-id + per-user
  HTTP rate limit (`MCP_RATE_LIMIT_PER_USER=1`), MCP handshake now
  declares `capabilities` + `instructions`. 7 ready-to-paste client
  configs under `examples/clients/` (Claude Desktop, Cursor, Cline,
  LM Studio, Zed, Continue.dev, OpenAI Agent SDK). Hardened systemd
  unit + NSSM Windows service installer.
- **Wave 4 — RE ops**: `bindiff` (function-level fingerprint diff),
  `rop_find` + `rop_chain` (gadget search + packed chain builder for
  x86-64 and aarch64), `unity_il2cpp_metadata` / `unreal_fnames` /
  `godot_pck` (game-engine metadata), `decompile_summarize` /
  `struct_name_suggest` / `explain_at_level` (model-aided RE via
  MCP sampling), `viz_call_graph` / `viz_cfg` (SVG graph rendering).

### Changed
- **`source.txt` → `source.txt.gz`** for every skill. Working tree
  drops from 19 GiB → ~3 GiB; new `bin/mcp-reverse unpack` /
  `pack` subcommands manage both layouts. The read helpers in the
  server (`safeRead`, `fileExists`, `grepFile`) transparently fall
  back to the `.gz` file, so every existing tool keeps working.
- `.gitignore` now ignores decompressed `skills/*/source.txt`.
- Server registers 100+ MCP tools (added 40+ in this release).

## [4.6.0] — 2026-10-26

### Added
- **Composite** `analyze_binary` — one-shot deep triage: `file_identify` → format-specific parser → Rich Header → Debug Directory → entropy per 64 K → top unique strings → crypto-constant scan.
- **Composite** `pe_debug_dir` — PE Debug Directory walker; extracts RSDS (GUID / age / PDB path) ready for `symsrv_download`, detects REPRO (Reproducible Build), POGO, VC_FEATURE, ILTCG, MPX, EX_DLLCHARACTERISTICS.
- **Composite** `compare_binaries` — fast side-by-side (sha256, format, entropy) before dropping to BinDiff / Diaphora.
- **BM25 search** `bm25_search` + `bm25_rebuild` — zero-dep inverted index over 4,200 skills with 10-minute TTL. Smoke-tested: `"battleye kernel shellcode"` → 1,095 hits across 4,230 docs; top-3 all relevant.
- **Audit log + rate limit** `audit_tail`, `audit_log`, `rate_limit_check`, `rate_limit_status` — JSONL rolling file; token-bucket per `(tool, agent)` opt-in via `MCP_RATE_LIMIT=1`.
- **Dynamic MCP Resources** — URI-addressable `gamehacking://skills/{name}`, `gamehacking://ags/{name}/source`, `gamehacking://plugins/{category}/{name}`, and more.
- **GitHub Release workflow** — tag `v*` → npm publish with provenance + multi-arch Docker to `ghcr.io/<owner>/mcp-reverse:<ver>` + release notes.

### Changed
- Server registers 111 MCP tools (+9 vs 4.5).
- README rewritten with hero section, Mermaid architecture, and comparison table.

## [4.5.0] — 2026-10-26

### Added
- Path sandbox (`MCP_FS_ALLOW` / `MCP_FS_DENY`) wired into every file-reading tool.
- Native container parsers: `zip_parse`, `apk_scan`, `dotnet_parse`, `cat_sniff`.
- Meta tools: `fs_sandbox_status`, `wiki_link_check`, `training_jsonl_export`, `symsrv_download`, `pattern_mine`, `mesh_orchestrate`.
- `Dockerfile` (multi-stage, non-root `node`, dumb-init), `docker-compose.yml`, `.dockerignore`.
- CLI `bin/mcp-reverse` with `serve / stats / lookup / search / tools / health`.
- 10 fresh game skills: Marvel Rivals, THE FINALS, Delta Force, Palworld, Deadlock, Arena Breakout, Grey Zone Warfare, Hunt: Showdown 1896, Blood Strike, XDefiant.

## [4.4.0] — 2026-10-26

### Added
- **Agent Mesh** — 15 tools letting Claude Code / Codex / ChatGPT / Cursor / Copilot / Gemini CLI share a workspace: register, DM, channels, task handoff with status machine, adversarial voting with confidence, shared KV knowledge-base, named locks with TTL. Zero-dep JSON persistence (`.agent-mesh/mesh.json`).
- **MCP Hub** — 6 tools making our server a CLIENT to other MCPs. `hub_connect`, `hub_list`, `hub_call`, `hub_disconnect`, `smart_decompile` (first available decompiler), `hub_consensus_call` (regex fan-out for adversarial comparison).
- `docs/agent-mesh.md` + `docs/mcp-hub.md`.
- 3 new e2e tests (mesh) over MCP stdio.

## [4.3.0] — 2026-10-26

### Added
- Dependabot cleared (ip-address, body-parser, fast-uri, zod).
- Native parsers: `minidump_parse`, `pdb70_identify` (returns MS symbol-server URL), `rich_header_parse`, `demangle` (MSVC + Itanium), `assetbundle_parse`, `pak_parse`, `il2cpp_metadata_parse`, `nso_parse`.
- Workflow tools: `offset_diff`, `offset_merge`, `sig_validate_cross_build`, `ac_risk_report`, `generate_cheat_sheet`.
- 15 new RE/debug backends: OllyDbg, AFL++, honggfuzz, LibAFL, WinAFL, V8 Inspector/CDP, idevice, adb, magisk, kdnet, gef, pwndbg, retdec, snowman.
- HTTP transport (`MCP_TRANSPORT=http`) + `/healthz` + `/metrics` (Prometheus).
- CI matrix (Node 18/20/22) with smoke-test.

## [4.2.0] — 2026-10-26

### Added
- 16 RE/debug MCP backend catalog with launch / HTTP / config emission.
- Native TS parsers: `pe_parse`, `elf_parse`, `macho_parse`, `dex_parse`, `wasm_parse`, `file_identify`, `aob_scan`, `entropy_scan`, `string_extract`, `hash_identify`, `signature_make`, `file_summary`.
- 32 new hand-written skills.
- 9 new RE/debug backend skills.
- 1 new catalog plugin.
- Vendored tool trees under `tools/vendor/vibe-re` and `tools/vendor/ida-pro-mcp`.
- FakePDB (mixaill, Apache-2.0) vendored under `tools/vendor/fakepdb` + `fakepdb_install` + `fakepdb_run` tools.

## [4.1.0] — 2026-10-26

### Added
- Enriched 498 plugin/agent/prompt/subagent files with category-specific detail.
- 6 new skills for better-options MCPs.
- `src/retools.ts` with 16 MCP tools for launching external backends.
