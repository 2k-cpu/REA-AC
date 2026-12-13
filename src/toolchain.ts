// ============================================================
// Locked toolchain manifest for EAC reverse-engineering work.
//
// Every version here is pinned for a reason: a driver-load harness
// built against SDK 10.0.26100.0 does not link cleanly against a
// different WDK header set, and a decompiler snapshot taken under
// Ghidra 12.2 is not reproducible on 11.x. The manifest is data,
// not an installer: it emits the exact commands, you run them.
//
// This registry is deliberately separate from BACKENDS in retools.ts.
// BACKENDS describes MCP server processes we spawn and talk to over
// stdio/http. Toolchain entries describe installed native tools that
// produce artifacts or observations: compilers, debuggers, dumpers,
// capture stacks. Mixing the two would make pick_re_backend offer
// cl.exe as a decompiler.
//
// Zero deps beyond zod. Nothing here executes anything.
// ============================================================

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export type ToolchainCategory =
  | "compiler"
  | "static-re"
  | "dynamic-re"
  | "kernel-debug"
  | "emulation"
  | "instrumentation"
  | "network"
  | "python"
  | "cli";

export interface ToolchainEntry {
  /** Stable id used by toolchain_get / toolchain_plan. */
  id: string;
  /** Display name. */
  name: string;
  category: ToolchainCategory;
  /** Locked version string. Exact. Never a range. */
  version: string;
  /** Commit sha when the version alone does not pin the artifact. */
  pin?: string;
  /** Install phase. Lower runs first; pip packages after the interpreter. */
  order: number;
  /** What this tool is for on the EAC bench. */
  role: string;
  /** Shell commands in order. Empty means bundled with another entry. */
  install: string[];
  /** One-shot probe that prints the installed version. */
  verify: string;
}

export const TOOLCHAIN: ToolchainEntry[] = [
  {
    id: "msvc",
    name: "MSVC C/C++ toolset (cl.exe)",
    category: "compiler",
    version: "14.51.36231",
    order: 10,
    role: "Builds x64 harnesses, dumpers, manual mappers and PoCs. The compiler banner reports 19.51 for this toolset.",
    install: [
      "vs_buildtools.exe --quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --add Microsoft.VisualStudio.Component.VC.14.51.36231.x86.x64 --includeRecommended",
    ],
    verify: "cl 2>&1 | findstr /C:\"Version 19.51\"",
  },
  {
    id: "windows-sdk",
    name: "Windows SDK",
    category: "compiler",
    version: "10.0.26100.0",
    order: 20,
    role: "User-mode headers, libs, signtool, Debugging Tools and the Performance Toolkit. Every user-mode artifact links against this.",
    install: [
      "winsdksetup.exe /quiet /features OptionId.DesktopCPPx64 OptionId.WindowsDesktopDebuggers OptionId.WindowsPerformanceToolkit",
    ],
    verify: "dir \"%ProgramFiles(x86)%\\Windows Kits\\10\\Include\\10.0.26100.0\"",
  },
  {
    id: "wdk",
    name: "Windows Driver Kit",
    category: "compiler",
    version: "10.0.26100.0",
    order: 30,
    role: "KM headers, wdm.lib and the driver build targets. A byovd or mapper payload that loads against a test-signed driver builds here.",
    install: [
      "wdksetup.exe /quiet /features +",
    ],
    verify: "dir \"%ProgramFiles(x86)%\\Windows Kits\\10\\Include\\10.0.26100.0\\km\"",
  },
  {
    id: "cmake",
    name: "CMake",
    category: "compiler",
    version: "3.30.4",
    order: 40,
    role: "Generates the Visual Studio projects for third-party RE libraries that ship CMake and not sln files.",
    install: [
      "winget install --id Kitware.CMake --version 3.30.4 --accept-source-agreements --accept-package-agreements",
    ],
    verify: "cmake --version",
  },
  {
    id: "nmake",
    name: "NMAKE",
    category: "compiler",
    version: "14.51.36231",
    order: 50,
    role: "Builds the makefile-based payloads that skip CMake. Ships with the toolset; run it from a vcvars64 prompt.",
    install: [],
    verify: "nmake /? | findstr /C:\"Microsoft (R) Program Maintenance Utility\"",
  },
  {
    id: "ghidra",
    name: "Ghidra",
    category: "static-re",
    version: "12.2",
    pin: "PUBLIC",
    order: 60,
    role: "Primary headless decompiler. Emits reproducible pseudocode dumps and backs the ghidra-mcp and superghidra bridges.",
    install: [
      "download ghidra_12.2_PUBLIC from https://github.com/NationalSecurityAgency/ghidra/releases (Ghidra_12.2_build)",
      "extract to C:\\Tools\\ghidra_12.2_PUBLIC",
      "setx GHIDRA_INSTALL_DIR C:\\Tools\\ghidra_12.2_PUBLIC",
    ],
    verify: "type C:\\Tools\\ghidra_12.2_PUBLIC\\Ghidra\\application.properties | findstr /C:\"application.version=12.2\"",
  },
  {
    id: "ida-pro",
    name: "IDA Pro",
    category: "static-re",
    version: "9.1",
    order: 70,
    role: "Second decompiler for cross-checking Hex-Rays output against Ghidra. Licensed seat; backs the ida-pro-mcp bridge.",
    install: [
      "run ida-pro_91_x64win.exe from the Hex-Rays download portal",
    ],
    verify: "dir \"C:\\Program Files\\IDA Pro 9.1\\ida64.exe\"",
  },
  {
    id: "hexrays",
    name: "Hex-Rays decompiler (x64)",
    category: "static-re",
    version: "9.1",
    order: 80,
    role: "The IDA decompiler itself. Ships with the IDA 9.1 installer; verify the plugin loads before trusting a dump.",
    install: [],
    verify: "dir \"C:\\Program Files\\IDA Pro 9.1\\plugins\\hexx64.dll\"",
  },
  {
    id: "binary-ninja",
    name: "Binary Ninja",
    category: "static-re",
    version: "4.2.6060",
    order: 90,
    role: "HLIL decompiler and the fastest triage of the three. Stable channel build 6060.",
    install: [
      "install Binary Ninja 4.2.6060 from https://binary.ninja/ (stable channel)",
    ],
    verify: "dir \"%LOCALAPPDATA%\\Vector35\\BinaryNinja\\binaryninja.exe\"",
  },
  {
    id: "novmp",
    name: "NoVmp",
    category: "static-re",
    version: "6c23c9a",
    pin: "6c23c9a",
    order: 100,
    role: "VMProtect devirtualizer. Lifts VM handlers into VTIL so they decompile as ordinary code. Master HEAD, last touched 2021; upstream is dormant, so the pin is the tree, not a release.",
    install: [
      "git submodule add https://github.com/can1357/NoVmp tools/novmp",
      "git -C tools/novmp checkout 6c23c9a",
      "git -C tools/novmp submodule update --init --recursive",
    ],
    verify: "git -C tools/novmp rev-parse --short HEAD",
  },
  {
    id: "vtil",
    name: "VTIL-Core (bundled with NoVmp)",
    category: "static-re",
    version: "25861ca",
    pin: "25861ca",
    order: 110,
    role: "Virtual-machine intermediate language NoVmp emits into. Ships as a NoVmp submodule, so the pin is the gitlink NoVmp 6c23c9a records, not a floating branch.",
    install: [],
    verify: "git -C tools/novmp/VTIL-Core rev-parse --short HEAD",
  },
  {
    id: "capstone",
    name: "Capstone",
    category: "python",
    version: "5.0.5",
    order: 300,
    role: "Disassembly engine under the emulators and signature tools. Version drift changes mnemonics in reports.",
    install: ["pip install capstone==5.0.5"],
    verify: "python -c \"import capstone; print(capstone.__version__)\"",
  },
  {
    id: "keystone",
    name: "Keystone engine",
    category: "python",
    version: "0.9.2",
    order: 310,
    role: "Assembler used to turn patched instructions back into bytes for trampolines and detour stubs.",
    install: ["pip install keystone-engine==0.9.2"],
    verify: "python -c \"import keystone; print(keystone.__version__)\"",
  },
  {
    id: "unicorn",
    name: "Unicorn engine",
    category: "emulation",
    version: "2.1.1",
    order: 320,
    role: "CPU emulator for string-decrypt loops and unpacker stubs that refuse to run under a real debugger.",
    install: ["pip install unicorn==2.1.1"],
    verify: "python -c \"import unicorn; print(unicorn.__version__)\"",
  },
  {
    id: "capa",
    name: "capa",
    category: "static-re",
    version: "7.3.0",
    order: 330,
    role: "Capability detection over PE files. Rule set version must match the engine or the hits are noise.",
    install: ["pip install capa==7.3.0"],
    verify: "capa --version",
  },
  {
    id: "pefile",
    name: "pefile",
    category: "python",
    version: "2024.8.26",
    order: 340,
    role: "PE parser behind the imphash and section-table tools. Pinned so import-table hashes stay comparable across runs.",
    install: ["pip install pefile==2024.8.26"],
    verify: "python -c \"import pefile; print(pefile.__version__)\"",
  },
  {
    id: "yara",
    name: "YARA",
    category: "static-re",
    version: "4.5.2",
    order: 350,
    role: "Pattern matching over packed samples and driver images. Rule syntax changes between minors.",
    install: [
      "download yara-4.5.2-<build>-win64.zip from https://github.com/VirusTotal/yara/releases/tag/v4.5.2",
      "extract to C:\\Tools\\yara-4.5.2 and add that folder to PATH",
    ],
    verify: "yara --version",
  },
  {
    id: "retdec",
    name: "RetDec",
    category: "static-re",
    version: "5.0",
    order: 120,
    role: "Third-opinion decompiler for blobs Ghidra mangles. Slower and shallower, but its C output often breaks a tie.",
    install: [
      "download retdec-v5.0-Windows-Release from https://github.com/avast/retdec/releases/tag/v5.0",
      "extract to C:\\Tools\\retdec-v5.0 and add its bin folder to PATH",
    ],
    verify: "retdec-decompiler --version",
  },
  {
    id: "procmon",
    name: "Process Monitor",
    category: "dynamic-re",
    version: "3.95",
    order: 200,
    role: "File/registry/process/network event trace. The first tool run against an unknown loader to see what it registers and where it lands.",
    install: [
      "download ProcessMonitor.zip from https://learn.microsoft.com/sysinternals/downloads/procmon",
      "extract to C:\\Tools\\Sysinternals\\Procmon",
    ],
    verify: "powershell -NoProfile -Command \"(Get-Item C:\\Tools\\Sysinternals\\Procmon\\Procmon64.exe).VersionInfo.ProductVersion\"",
  },
  {
    id: "process-hacker",
    name: "System Informer (Process Hacker)",
    category: "dynamic-re",
    version: "2.39",
    order: 210,
    role: "Handle, thread and memory inspection with kernel driver support. Reads what Task Manager hides; 2.39 is the last line before the 3.x rename.",
    install: [
      "download systeminformer-2.39-setup.exe from https://github.com/winsiderss/systeminformer/releases/tag/v2.39",
      "run the installer",
    ],
    verify: "powershell -NoProfile -Command \"(Get-Item 'C:\\Program Files\\SystemInformer\\SystemInformer.exe').VersionInfo.ProductVersion\"",
  },
  {
    id: "windbg",
    name: "WinDbg (Windows Debugging Tools)",
    category: "kernel-debug",
    version: "10.0.26100.1742",
    order: 240,
    role: "Kernel-mode debugging, !analyze on bugchecks, and the dx/cx command language. Required before touching any driver that can BSOD the box.",
    install: [
      "download the WinDbg MSIX bundle from https://aka.ms/windbg/download",
      "install with: Add-AppxPackage .\\WinDbg.msixbundle",
      "add C:\\Program Files (x86)\\Windows Kits\\10\\Debuggers\\x64 to PATH",
    ],
    verify: "windbgx -version",
  },
  {
    id: "livekd",
    name: "LiveKD",
    category: "kernel-debug",
    version: "5.63",
    order: 250,
    role: "Local kernel debugging without a second machine. Drops the live kernel into a dump WinDbg can open read-only.",
    install: [
      "download LiveKd.zip from https://learn.microsoft.com/sysinternals/downloads/livekd",
      "extract to C:\\Tools\\Sysinternals\\LiveKd",
    ],
    verify: "powershell -NoProfile -Command \"(Get-Item C:\\Tools\\Sysinternals\\LiveKd\\livekd64.exe).VersionInfo.ProductVersion\"",
  },
  {
    id: "xperf",
    name: "Windows Performance Toolkit (xperf / WPR)",
    category: "kernel-debug",
    version: "10.0.26100",
    order: 260,
    role: "ETW capture and stack walking. The only reliable way to see a driver's actual call path under load instead of guessing from disassembly.",
    install: [
      "included in the Windows SDK installer under OptionId.WindowsPerformanceToolkit",
      "add C:\\Program Files (x86)\\Windows Kits\\10\\Windows Performance Toolkit to PATH",
    ],
    verify: "xperf -help | findstr /C:\"Microsoft (R) Windows Performance Analyzer\"",
  },
  {
    id: "python",
    name: "CPython",
    category: "python",
    version: "3.11.9",
    order: 280,
    role: "Interpreter for every pip tool below. 3.12 breaks a few of the pinned wheels (keystone, capstone pre-5.0.1); 3.11.9 is the safe floor.",
    install: [
      "winget install --id Python.Python.3.11 --version 3.11.9 --accept-source-agreements --accept-package-agreements",
      "python -m pip install --upgrade pip==24.3.1",
    ],
    verify: "python --version",
  },
  {
    id: "frida",
    name: "Frida",
    category: "instrumentation",
    version: "16.5.9",
    order: 150,
    role: "Dynamic instrumentation for live targets: hook resolution, argument capture, runtime patching. Pinned because script APIs shift between minors.",
    install: ["pip install frida==16.5.9", "pip install frida-tools==13.7.1"],
    verify: "frida --version",
  },
  {
    id: "frida-trace",
    name: "frida-trace",
    category: "instrumentation",
    version: "13.7.1",
    pin: "ships inside frida-tools 13.7.1",
    order: 160,
    role: "Trace helper shipped with frida-tools. Used for quick import/call census before writing a full script.",
    install: ["included in frida-tools 13.7.1 above"],
    verify: "frida-trace --version",
  },
  {
    id: "requests",
    name: "requests",
    category: "python",
    version: "2.32.3",
    order: 360,
    role: "HTTP client for the network probes and license-check teardowns that ship as Python scripts.",
    install: ["pip install requests==2.32.3"],
    verify: "python -c \"import requests; print(requests.__version__)\"",
  },
  {
    id: "dnspython",
    name: "dnspython",
    category: "python",
    version: "2.7.0",
    order: 370,
    role: "DNS resolution and record enumeration for backend and C2 host mapping.",
    install: ["pip install dnspython==2.7.0"],
    verify: "python -c \"import dns; print(dns.__version__)\"",
  },
  {
    id: "cryptography",
    name: "cryptography",
    category: "python",
    version: "43.0.3",
    order: 380,
    role: "AES/RSA primitives and X.509 parsing. Required by mitmproxy and used directly when a target rolls its own TLS.",
    install: ["pip install cryptography==43.0.3"],
    verify: "python -c \"import cryptography; print(cryptography.__version__)\"",
  },
  {
    id: "mitmproxy",
    name: "mitmproxy",
    category: "network",
    version: "11.0.0",
    order: 400,
    role: "TLS interception for license checks, telemetry and launcher auth. Scripts against 11.0.0 addons API; older majors drop the flow filters used here.",
    install: ["pip install mitmproxy==11.0.0"],
    verify: "mitmdump --version",
  },
  {
    id: "wireshark",
    name: "Wireshark",
    category: "network",
    version: "4.4.2",
    order: 410,
    role: "Packet capture and tshark dissection when the traffic is not plain HTTP or refuses a proxy.",
    install: [
      "winget install --id WiresharkFoundation.Wireshark --version 4.4.2 --accept-source-agreements --accept-package-agreements",
      "add C:\\Program Files\\Wireshark to PATH for tshark and capinfos",
    ],
    verify: "tshark --version",
  },
  {
    id: "wget2",
    name: "wget2",
    category: "cli",
    version: "2.1.0",
    order: 500,
    role: "Recursive mirroring of update and CDN endpoints. Faster and more parallel than classic wget on large manifest trees.",
    install: ["winget install --id GNU.Wget2 --version 2.1.0 --accept-source-agreements --accept-package-agreements"],
    verify: "wget2 --version",
  },
  {
    id: "curl",
    name: "curl",
    category: "cli",
    version: "8.11.0",
    pin: "ships with Windows 11 24H2; do not shadow it with the Git-for-Windows copy",
    order: 510,
    role: "Single-shot requests, header inspection and auth replay. The system copy is already pinned by the OS image.",
    install: ["included with Windows 11 24H2 (C:\\Windows\\System32\\curl.exe)"],
    verify: "curl --version",
  },
  {
    id: "nmap",
    name: "Nmap",
    category: "network",
    version: "7.95",
    order: 520,
    role: "Port and service enumeration against lab and staging hosts. NSE scripts drive the version fingerprints.",
    install: [
      "winget install --id Insecure.Nmap --version 7.95 --accept-source-agreements --accept-package-agreements",
      "install Npcap 1.79 when prompted for raw socket support",
    ],
    verify: "nmap --version",
  },
  {
    id: "gobuster",
    name: "gobuster",
    category: "cli",
    version: "3.6.0",
    order: 530,
    role: "Directory and vhost brute force against web panels exposed by game servers. Single static binary, version-pinned wordlist behaviour.",
    install: [
      "go install github.com/OJ/gobuster/v3@v3.6.0",
      "or drop the v3.6.0 windows/amd64 release binary on PATH",
    ],
    verify: "gobuster version",
  },
  {
    id: "openssl",
    name: "OpenSSL",
    category: "cli",
    version: "3.4.0",
    order: 540,
    role: "Key handling, cert inspection and manual TLS probes. Also the fallback for pinning checks when a launcher ships a custom trust store.",
    install: [
      "winget install --id ShiningLight.OpenSSL.Dev --version 3.4.0 --accept-source-agreements --accept-package-agreements",
      "or install OpenSSL 3.4.0 from slproweb Win64 build and add its bin to PATH",
    ],
    verify: "openssl version",
  },
];

// ------------------------------------------------------------
// Query surface
// ------------------------------------------------------------

function formatEntry(entry: ToolchainEntry): string {
  const lines: string[] = [];
  lines.push(`## ${entry.name} — ${entry.version}`);
  lines.push("");
  lines.push(`- id: \`${entry.id}\``);
  lines.push(`- category: \`${entry.category}\``);
  lines.push(`- order: ${entry.order}`);
  if (entry.pin) lines.push(`- pin: ${entry.pin}`);
  lines.push(`- role: ${entry.role}`);
  lines.push("");
  lines.push("Install:");
  for (const step of entry.install) lines.push(`1. ${step}`);
  lines.push("");
  lines.push(`Verify: \`${entry.verify}\``);
  return lines.join("\n");
}

export function registerToolchainTools(server: McpServer): void {
  server.tool(
    "toolchain_list",
    "List the locked REA-AC toolchain manifest. Every version is pinned; this is the reproducible build contract, not an install probe.",
    {
      category: z
        .enum(["compiler", "static-re", "dynamic-re", "kernel-debug", "emulation", "instrumentation", "network", "python", "cli"])
        .optional()
        .describe("Filter to one category. Omit for the full manifest."),
    },
    async ({ category }) => {
      const rows = TOOLCHAIN.filter((e) => (category ? e.category === category : true)).sort(
        (a, b) => a.order - b.order,
      );
      if (rows.length === 0) {
        return { content: [{ type: "text" as const, text: `No toolchain entries in category \`${category}\`.` }] };
      }
      const header = "| order | id | name | version | category |";
      const sep = "| --- | --- | --- | --- | --- |";
      const body = rows.map(
        (e) => `| ${e.order} | \`${e.id}\` | ${e.name} | ${e.version} | ${e.category} |`,
      );
      const out = [
        `# REA-AC toolchain — ${rows.length} pinned entries`,
        "",
        header,
        sep,
        ...body,
        "",
        "Call `toolchain_get` for install steps and the verify probe.",
      ];
      return { content: [{ type: "text" as const, text: out.join("\n") }] };
    },
  );

  server.tool(
    "toolchain_get",
    "Show one toolchain entry in full: pinned version, role, install steps and the verify probe.",
    { id: z.string().min(1).describe("Entry id, e.g. 'ghidra', 'novmp', 'frida'.") },
    async ({ id }) => {
      const entry = TOOLCHAIN.find((e) => e.id === id);
      if (!entry) {
        const known = TOOLCHAIN.map((e) => e.id).join(", ");
        return {
          content: [{ type: "text" as const, text: `Unknown entry \`${id}\`. Known ids: ${known}` }],
          isError: true,
        };
      }
      return { content: [{ type: "text" as const, text: formatEntry(entry) }] };
    },
  );

  server.tool(
    "toolchain_plan",
    "Emit the install plan in dependency order (compiler and SDK first, Python interpreter before its wheels, network last). Each step carries its verify probe.",
    {},
    async () => {
      const rows = [...TOOLCHAIN].sort((a, b) => a.order - b.order);
      const out: string[] = [`# Install plan — ${rows.length} steps`, ""];
      rows.forEach((e, i) => {
        out.push(`## ${i + 1}. ${e.name} ${e.version}`);
        out.push(`Category: \`${e.category}\` · id: \`${e.id}\``);
        if (e.pin) out.push(`Pin: ${e.pin}`);
        for (const step of e.install) out.push(`- ${step}`);
        out.push(`- verify: \`${e.verify}\``);
        out.push("");
      });
      return { content: [{ type: "text" as const, text: out.join("\n") }] };
    },
  );
}
