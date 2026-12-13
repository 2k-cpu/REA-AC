# Locked toolchain

Every tool below carries an exact version. Nothing floats. A build produced on this
bench must be reproducible on a second machine from this file alone, and a report that
cites a Ghidra or Unicorn finding is only meaningful if the reader knows which build
produced it.

The manifest is code, not just prose: `src/toolchain.ts` exports `TOOLCHAIN`, and the
MCP server exposes it through three read-only tools.

| Tool | What it returns |
| --- | --- |
| `toolchain_list` | The table below, optionally filtered by `category` |
| `toolchain_get` | One entry in full: role, install steps, verify probe |
| `toolchain_plan` | Every entry in dependency order with its verify probe, for a clean install |

These tools never probe the machine. They report the contract, not what happens to be
installed. Run the verify probes yourself (or through a shell tool) to compare.

## Relationship to the backend registry

`src/retools.ts` holds `BACKENDS` — MCP servers that `launch_re_backend` can spawn.
That registry is about things the agent can *talk to* over a protocol. This manifest is
about the compilers, SDKs, debuggers and CLI utilities that sit underneath: the build
chain that produces a driver, the debugger you attach with, the hashing library a script
imports. They are deliberately separate files, because an entry with no transport does
not belong in a table keyed by `ReBackendId`.

Where the two overlap — Ghidra, IDA, Binary Ninja, WinDbg, Frida, Capstone, Unicorn,
YARA, Wireshark, mitmproxy, retdec — the version here is authoritative and the backend
note should point back at this file.

## Manifest

| # | id | Tool | Version | Category |
| --- | --- | --- | --- | --- |
| 1 | `msvc` | MSVC C/C++ toolset (cl.exe) | 14.51.36231 | compiler |
| 2 | `windows-sdk` | Windows SDK | 10.0.26100.0 | compiler |
| 3 | `wdk` | Windows Driver Kit | 10.0.26100.0 | compiler |
| 4 | `cmake` | CMake | 3.30.4 | compiler |
| 5 | `nmake` | NMAKE | 14.51.36231 | compiler |
| 6 | `ghidra` | Ghidra | 12.2 * | static-re |
| 7 | `ida-pro` | IDA Pro | 9.1 | static-re |
| 8 | `hexrays` | Hex-Rays decompiler (x64) | 9.1 | static-re |
| 9 | `binary-ninja` | Binary Ninja | 4.2.6060 | static-re |
| 10 | `novmp` | NoVmp | 6c23c9a * | static-re |
| 11 | `vtil` | VTIL-Core (bundled with NoVmp) | 25861ca * | static-re |
| 12 | `retdec` | RetDec | 5.0 | static-re |
| 13 | `frida` | Frida | 16.5.9 | instrumentation |
| 14 | `frida-trace` | frida-trace | 13.7.1 * | instrumentation |
| 15 | `procmon` | Process Monitor | 3.95 | dynamic-re |
| 16 | `process-hacker` | System Informer (Process Hacker) | 2.39 | dynamic-re |
| 17 | `windbg` | WinDbg (Windows Debugging Tools) | 10.0.26100.1742 | kernel-debug |
| 18 | `livekd` | LiveKD | 5.63 | kernel-debug |
| 19 | `xperf` | Windows Performance Toolkit (xperf / WPR) | 10.0.26100 | kernel-debug |
| 20 | `python` | CPython | 3.11.9 | python |
| 21 | `capstone` | Capstone | 5.0.5 | python |
| 22 | `keystone` | Keystone engine | 0.9.2 | python |
| 23 | `unicorn` | Unicorn engine | 2.1.1 | emulation |
| 24 | `capa` | capa | 7.3.0 | static-re |
| 25 | `pefile` | pefile | 2024.8.26 | python |
| 26 | `yara` | YARA | 4.5.2 | static-re |
| 27 | `requests` | requests | 2.32.3 | python |
| 28 | `dnspython` | dnspython | 2.7.0 | python |
| 29 | `cryptography` | cryptography | 43.0.3 | python |
| 30 | `mitmproxy` | mitmproxy | 11.0.0 | network |
| 31 | `wireshark` | Wireshark | 4.4.2 | network |
| 32 | `wget2` | wget2 | 2.1.0 | cli |
| 33 | `curl` | curl | 8.11.0 * | cli |
| 34 | `nmap` | Nmap | 7.95 | network |
| 35 | `gobuster` | gobuster | 3.6.0 | cli |
| 36 | `openssl` | OpenSSL | 3.4.0 | cli |

`*` marks an entry whose version is carried by another package rather than installed
under its own name.

## Carried versions

- **Ghidra** (`ghidra`): PUBLIC
- **NoVmp** (`novmp`): 6c23c9a
- **VTIL-Core (bundled with NoVmp)** (`vtil`): 25861ca
- **frida-trace** (`frida-trace`): ships inside frida-tools 13.7.1
- **curl** (`curl`): ships with Windows 11 24H2; do not shadow it with the Git-for-Windows copy

## Install phases

Order matters. The compiler and SDK produce the headers the rest of the bench assumes;
the Windows debuggers must be present before a kernel target is opened; every Python
wheel needs its interpreter pinned first. `toolchain_plan` emits exactly this order.

### 1. Build chain — 10 to 50

MSVC 14.51.36231, Windows SDK 10.0.26100.0, WDK 10.0.26100.0, CMake 3.30.4, NMake.
Installed through the Visual Studio Build Tools installer so the SDK and WDK land in the
same `Windows Kits\10` tree that the environment scripts expect. A WDK whose version
differs from the SDK by one revision will not link `ntddk.h` cleanly against
`winnt.h`; keep them matched.

### 2. Static RE — 60 to 120

Ghidra 12.2 Public, IDA Pro 9.1 with Hex-Rays 9.1, Binary Ninja 4.2.6060, RetDec 5.0.
Ghidra 12.x moved the headless launcher and changed the default analysis profile, so
script arguments written against 11.x will not run unmodified. Binary Ninja personal
serial files are version-scoped; a 4.2 licence will not unlock an older 3.x install.

### 3. Emulation and Python wheels — 280 to 350

CPython 3.11.9 first, then Capstone 5.0.5, Keystone 0.9.2, Unicorn 2.1.1, capa 7.3.0,
pefile 2024.8.26, YARA 4.5.2. The interpreter pin is not cosmetic: the pinned Keystone
wheel and Capstone builds below 5.0.1 have no 3.12 wheels, and a source build of Keystone
on Windows needs a toolchain that is not part of this bench. Do not substitute `python`
from the Store without unshimming it.

### 4. Instrumentation — 150 to 160

Frida 16.5.9 plus frida-tools 13.7.1. The Python bindings and the injected agent share
one ABI; a 16.5 client will not talk to a 17.x gadget loaded in a target, and script
exports introduced or removed in a minor break silently rather than loudly.

### 5. Dynamic and kernel debug — 200 to 260

Process Monitor 3.95, Process Hacker 2.39, WinDbg 10.0.26100.1742, LiveKD 5.63, Windows
Performance Toolkit (xperf / WPR) 10.0.26100. LiveKD pairs with the Sysinternals suite
version; mixing a 5.6x `livekd64.exe` with an older `dbghelp.dll` fails on symbol load
before the target is reached.

### 6. Decompiler research — 100 to 110

NoVmp pinned at commit `6c23c9a`, with VTIL-Core carried inside it. This is the only entry
that is pinned by commit rather than release, because upstream is dormant: `6c23c9a` is the
master HEAD, last touched in 2021, and there is no tagged release to name instead. Clone at
the exact commit and let the nested submodules resolve:

    git submodule add https://github.com/can1357/NoVmp tools/novmp
    git -C tools/novmp checkout 6c23c9a
    git -C tools/novmp submodule update --init --recursive

Then build with the CMake from phase 1. VTIL needs no separate checkout; NoVmp's own
`.gitmodules` pins `VTIL-Core` at `25861ca` and `linux-pe` at `30aae56`, and the recursive
update lands both.

### 7. Network — 360 to 540

mitmproxy 11.0.0, Wireshark 4.4.2, requests 2.32.3, dnspython 2.7.0, cryptography 43.0.3,
wget2 2.1.0, curl 8.11.0, Nmap 7.95, gobuster 3.6.0, OpenSSL 3.4.0. mitmproxy 11 changed
its addon entry points, so scripts written for 10.x need the new `addons` signature.
The system `curl` is left alone deliberately; shadowing it with the Git-for-Windows
build changes TLS backends under scripts that do not expect it.

## Explainability

A finding is only as good as the build that produced it. When a report cites a
decompiler output, an emulated string, or a hook that resolved, name the version from
this table. When a probe succeeds on one machine and fails on another, diff the tables
first — a drifted minor explains most of it.

## Verify probes

| id | Verify probe |
| --- | --- |
| `msvc` | `cl 2>&1 \| findstr /C:"Version 19.51"` |
| `windows-sdk` | `dir "%ProgramFiles(x86)%\Windows Kits\10\Include\10.0.26100.0"` |
| `wdk` | `dir "%ProgramFiles(x86)%\Windows Kits\10\Include\10.0.26100.0\km"` |
| `cmake` | `cmake --version` |
| `nmake` | `nmake /? \| findstr /C:"Microsoft (R) Program Maintenance Utility"` |
| `ghidra` | `type C:\Tools\ghidra_12.2_PUBLIC\Ghidra\application.properties \| findstr /C:"application.version=12.2"` |
| `ida-pro` | `dir "C:\Program Files\IDA Pro 9.1\ida64.exe"` |
| `hexrays` | `dir "C:\Program Files\IDA Pro 9.1\plugins\hexx64.dll"` |
| `binary-ninja` | `dir "%LOCALAPPDATA%\Vector35\BinaryNinja\binaryninja.exe"` |
| `novmp` | `git -C tools/novmp rev-parse --short HEAD` |
| `vtil` | `git -C tools/novmp/VTIL-Core rev-parse --short HEAD` |
| `retdec` | `retdec-decompiler --version` |
| `frida` | `frida --version` |
| `frida-trace` | `frida-trace --version` |
| `procmon` | `powershell -NoProfile -Command "(Get-Item C:\Tools\Sysinternals\Procmon\Procmon64.exe).VersionInfo.ProductVersion"` |
| `process-hacker` | `powershell -NoProfile -Command "(Get-Item 'C:\Program Files\SystemInformer\SystemInformer.exe').VersionInfo.ProductVersion"` |
| `windbg` | `windbgx -version` |
| `livekd` | `powershell -NoProfile -Command "(Get-Item C:\Tools\Sysinternals\LiveKd\livekd64.exe).VersionInfo.ProductVersion"` |
| `xperf` | `xperf -help \| findstr /C:"Microsoft (R) Windows Performance Analyzer"` |
| `python` | `python --version` |
| `capstone` | `python -c "import capstone; print(capstone.__version__)"` |
| `keystone` | `python -c "import keystone; print(keystone.__version__)"` |
| `unicorn` | `python -c "import unicorn; print(unicorn.__version__)"` |
| `capa` | `capa --version` |
| `pefile` | `python -c "import pefile; print(pefile.__version__)"` |
| `yara` | `yara --version` |
| `requests` | `python -c "import requests; print(requests.__version__)"` |
| `dnspython` | `python -c "import dns; print(dns.__version__)"` |
| `cryptography` | `python -c "import cryptography; print(cryptography.__version__)"` |
| `mitmproxy` | `mitmdump --version` |
| `wireshark` | `tshark --version` |
| `wget2` | `wget2 --version` |
| `curl` | `curl --version` |
| `nmap` | `nmap --version` |
| `gobuster` | `gobuster version` |
| `openssl` | `openssl version` |

Run them after install, and again before trusting a machine that has been handed to you.
