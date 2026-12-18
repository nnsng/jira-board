import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { stdin as input, stdout as output } from "node:process";
import { createInterface } from "node:readline/promises";

const TARGETS = [
  {
    id: "mac-arm64",
    label: "macOS Apple Silicon (arm64)",
    hostOs: "darwin",
    rustTarget: "aarch64-apple-darwin",
    bundles: "app",
  },
  {
    id: "mac-x64",
    label: "macOS Intel (x64)",
    hostOs: "darwin",
    rustTarget: "x86_64-apple-darwin",
    bundles: "app",
  },
  {
    id: "mac-universal",
    label: "macOS Universal (arm64 + x64)",
    hostOs: "darwin",
    rustTarget: "universal-apple-darwin",
    bundles: "app",
  },
  {
    id: "win-x64",
    label: "Windows x64 (NSIS installer)",
    hostOs: "win32",
    rustTarget: "x86_64-pc-windows-msvc",
    bundles: "nsis",
  },
  {
    id: "win-arm64",
    label: "Windows ARM64 (NSIS installer)",
    hostOs: "win32",
    rustTarget: "aarch64-pc-windows-msvc",
    bundles: "nsis",
  },
  {
    id: "current",
    label: `Current host default (${process.platform}/${process.arch})`,
    hostOs: process.platform,
    rustTarget: null,
    bundles: process.platform === "darwin" ? "app" : null,
  },
];

function run(cmd, args) {
  return spawnSync(cmd, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

function ensureRustTarget(rustTarget) {
  if (!rustTarget) return true;
  if (rustTarget === "universal-apple-darwin") {
    return ensureRustTarget("aarch64-apple-darwin") && ensureRustTarget("x86_64-apple-darwin");
  }

  const check = spawnSync("rustup", ["target", "list", "--installed"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (check.status !== 0) return true; // Skip check if rustup is unavailable

  const installed = check.stdout.split(/\r?\n/).map((s) => s.trim());
  if (installed.includes(rustTarget)) return true;

  console.log(`\nInstalling Rust target: ${rustTarget}...`);
  const add = run("rustup", ["target", "add", rustTarget]);
  return add.status === 0;
}

function printTargets() {
  console.log("Available build targets:\n");
  TARGETS.forEach((t, idx) => {
    const note = t.hostOs !== process.platform ? ` [requires ${t.hostOs}]` : "";
    console.log(`  ${idx + 1}. ${t.id.padEnd(14)} - ${t.label}${note}`);
  });
  console.log("\nOptions: --install (-i), --list (-l)\n");
}

function parseArgs(argv) {
  let targetArg = null;
  let shouldInstall = false;
  let listOnly = false;

  for (const arg of argv) {
    if (arg === "--list" || arg === "-l") {
      listOnly = true;
    } else if (arg === "--install" || arg === "-i") {
      shouldInstall = true;
    } else if (!arg.startsWith("-") && !targetArg) {
      targetArg = arg;
    }
  }

  return { targetArg, shouldInstall, listOnly };
}

async function selectTarget(targetArg) {
  if (targetArg) {
    const match = TARGETS.find((t) => t.id === targetArg);
    if (!match) {
      console.error(`Unknown target: "${targetArg}"\n`);
      printTargets();
      process.exit(1);
    }
    return match;
  }

  printTargets();
  const rl = createInterface({ input, output });
  try {
    const answer = (
      await rl.question(`Select target [1-${TARGETS.length}] or id (default: current): `)
    ).trim();

    if (!answer) {
      return TARGETS.find((t) => t.id === "current");
    }

    const index = Number(answer);
    if (Number.isInteger(index) && index >= 1 && index <= TARGETS.length) {
      return TARGETS[index - 1];
    }

    const byId = TARGETS.find((t) => t.id === answer);
    if (byId) return byId;

    console.error(`Invalid selection: "${answer}"`);
    process.exit(1);
  } finally {
    rl.close();
  }
}

function findNewestEntry(dir, predicate) {
  if (!existsSync(dir)) return null;
  const entries = readdirSync(dir)
    .filter(predicate)
    .map((name) => {
      const fullPath = path.join(dir, name);
      return { name, fullPath, mtimeMs: statSync(fullPath).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return entries[0] ?? null;
}

function getBundleDir(rustTarget) {
  const base = path.resolve(process.cwd(), "src-tauri", "target");
  return rustTarget
    ? path.join(base, rustTarget, "release", "bundle")
    : path.join(base, "release", "bundle");
}

function installArtifact(target) {
  const bundleDir = getBundleDir(target.rustTarget);

  if (process.platform === "win32") {
    const nsisDir = path.join(bundleDir, "nsis");
    const installer = findNewestEntry(nsisDir, (n) => n.endsWith("-setup.exe"));
    if (!installer) {
      console.error(`No NSIS installer (*-setup.exe) found in ${nsisDir}`);
      process.exit(1);
    }
    console.log(`\nLaunching ${installer.name}...`);
    const res = spawnSync(installer.fullPath, [], { stdio: "inherit" });
    if (res.status !== 0) process.exit(res.status ?? 1);
    console.log("Install complete!");
    return;
  }

  if (process.platform === "darwin") {
    const macosDir = path.join(bundleDir, "macos");
    const appBundle = findNewestEntry(macosDir, (n) => n.endsWith(".app"));
    if (!appBundle) {
      console.error(`No .app bundle found in ${macosDir}`);
      process.exit(1);
    }
    const dest = path.join("/Applications", appBundle.name);
    console.log(`\nInstalling ${appBundle.name} to /Applications...`);
    if (existsSync(dest)) {
      rmSync(dest, { recursive: true, force: true });
    }
    cpSync(appBundle.fullPath, dest, { recursive: true });
    console.log(`Installed to ${dest}`);
    return;
  }

  console.log(
    `\nAuto-install is not supported on ${process.platform}. Bundle output: ${bundleDir}`,
  );
}

async function promptInstall() {
  const rl = createInterface({ input, output });
  try {
    const answer = (await rl.question("\nInstall now? [y/N]: ")).trim().toLowerCase();
    return answer === "y" || answer === "yes";
  } finally {
    rl.close();
  }
}

async function main() {
  const { targetArg, shouldInstall, listOnly } = parseArgs(process.argv.slice(2));

  if (listOnly) {
    printTargets();
    process.exit(0);
  }

  const target = await selectTarget(targetArg);

  if (target.hostOs !== process.platform) {
    console.warn(
      `\nWarning: "${target.id}" targets "${target.hostOs}", but current OS is "${process.platform}".`,
    );
    console.warn("Tauri desktop builds generally require running on the matching host OS.\n");
  }

  if (!ensureRustTarget(target.rustTarget)) {
    console.error(`Failed to install Rust target ${target.rustTarget}.`);
    process.exit(1);
  }

  const tauriArgs = ["run", "tauri", "build"];
  if (target.rustTarget || target.bundles) {
    tauriArgs.push("--");
    if (target.rustTarget) {
      tauriArgs.push("--target", target.rustTarget);
    }
    if (target.bundles) {
      tauriArgs.push("--bundles", target.bundles);
    }
  }

  console.log(`\nBuilding "${target.label}"...`);
  console.log(`> npm ${tauriArgs.join(" ")}\n`);

  const res = run("npm", tauriArgs);
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }

  const canInstall =
    target.hostOs === process.platform &&
    (process.platform === "win32" || process.platform === "darwin");

  if (!canInstall) {
    return;
  }

  const installNow = shouldInstall || (await promptInstall());
  if (installNow) {
    installArtifact(target);
  }
}

main();
