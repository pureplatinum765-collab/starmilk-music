// Proposed replacement for scripts/verify-static.mjs in starmilk-music,
// updated Dec 31, 2026 for the new-layout homepage. Keeps the old contract's
// intent (canonical URLs, mission language, valid JSON/JS, design tokens)
// without requiring the old homepage structure (self-closing meta tags,
// twitter:image, MusicGroup JSON-LD, no inline <style>, DNA artifact id,
// exact supporter sentences).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const expectedOrigin = "https://starmilk.org/";
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };

function collectJavaScript(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if ([".git", ".github", "node_modules"].includes(entry.name)) return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectJavaScript(path);
    return entry.isFile() && entry.name.endsWith(".js") ? [path] : [];
  });
}

const index = readFileSync(join(root, "index.html"), "utf8");
check(new RegExp(`<link rel="canonical" href="${expectedOrigin}"\\s*/?>`).test(index),
  "index.html is missing the canonical starmilk.org URL");
check(new RegExp(`<meta property="og:url" content="${expectedOrigin}"\\s*/?>`).test(index),
  "index.html Open Graph URL is not canonical");
check(/<meta property="og:image" content="https:\/\/starmilk\.org\/[^"]+"\s*\/?>/.test(index),
  "index.html Open Graph image is not hosted on the canonical domain");
check(readFileSync(join(root, "CNAME"), "utf8").trim() === "starmilk.org",
  "CNAME must contain exactly starmilk.org");
check(!index.includes("starmilk-legacy-styles"),
  "disabled legacy stylesheet must not return to index.html");
check(index.includes("The song began with the pain of stigma and being misunderstood."),
  "STARMILK origin language is missing");
check(!index.includes("childhood trauma"),
  "public-facing homepage copy should use the broader STARMILK literary register");

if (existsSync(join(root, "starmilk-refactor.css"))) {
  const stylesheet = readFileSync(join(root, "starmilk-refactor.css"), "utf8");
  check(stylesheet.includes("--space-10:"), "canonical stylesheet is missing the spacing token scale");
  check(stylesheet.includes("--dur-fast:") && stylesheet.includes("--dur-ritual:"),
    "canonical stylesheet is missing the motion duration scale");
  check(stylesheet.includes("--surface-base:") && stylesheet.includes("--text-primary:"),
    "canonical stylesheet is missing semantic surface/text tokens");
}

for (const htmlFile of ["index.html", "visualizer.html"]) {
  if (!existsSync(join(root, htmlFile))) continue;
  const html = readFileSync(join(root, htmlFile), "utf8");
  for (const match of html.matchAll(/<script\s+type="(?:application\/ld\+json|speculationrules)">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(match[1]); }
    catch (e) { failures.push(`${htmlFile} contains invalid inline JSON script: ${e.message}`); }
  }
}

for (const filename of ["manifest.json", "starmilk-tracks.json", "starmilk-citations.json"]) {
  if (!existsSync(join(root, filename))) continue;
  try { JSON.parse(readFileSync(join(root, filename), "utf8")); }
  catch (error) { failures.push(`${filename} is not valid JSON: ${error.message}`); }
}

for (const file of collectJavaScript(root)) {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); }
  catch (error) {
    failures.push(`${relative(root, file)} has invalid JavaScript syntax: ${error.stderr?.toString().trim() || error.message}`);
  }
}

if (failures.length) {
  console.error("STARMILK static verification failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log("STARMILK static verification passed.");
