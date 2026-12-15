import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash, createHmac } from "node:crypto";
import { zipSync, unzipSync } from "fflate";
import { parse, stringify } from "yaml";
import assert from "node:assert/strict";
import { posix } from "node:path";
import { build } from "vite";

// Build fresh assets before capturing the package checksums. No Node runtime
// is required on the importing server in AUTO or NEVER mode.
await build({ build: { emptyOutDir: true } });
process.chdir("..");
const required = [
  "course",
  "chapter",
  "instructor",
  "question",
  "quiz",
  "assignment",
  "rule",
];
const manifest = parse(readFileSync("site-package.yaml", "utf8"));
const files = {};
function add(path) {
  files[path] = readFileSync(path);
}
add("template/package.json");
add("template/public/olc-site.txt");
for (const file of ["academy.svg", "study.svg", "soon.svg"])
  add("template/public/assets/" + file);
for (const dir of ["models", "search", "workflows", "docs", "template/src"]) {
  for (const name of readdirSync(dir))
    if (/^[\w.-]+\.(yaml|md|tsx?|css)$/.test(name)) add(dir + "/" + name);
}
for (const name of [
  "index.html",
  "vite.config.ts",
  "tsconfig.json",
  "serve.mjs",
  "package-site.mjs",
])
  add("template/" + name);
const dist = "template/dist/";
const webapp = {};
for (const file of readdirSync(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!file.isFile()) continue;
  const path = posix.join(file.parentPath.replaceAll("\\", "/"), file.name);
  assert.ok(path.startsWith(dist) && !path.endsWith(".map"));
  add(path);
  webapp[path.slice(dist.length)] = files[path];
}
for (const name of ["academy.svg", "study.svg", "soon.svg"])
  assert.ok(webapp["assets/" + name]?.length, name);
const html = webapp["index.html"].toString();
const assets = [...html.matchAll(/(?:href|src)="\.\/(assets\/[^"]+)"/g)];
for (const suffix of [".js", ".css"]) {
  assert.ok(assets.some(([, path]) => path.endsWith(suffix)));
}
for (const [, path] of assets) assert.ok(webapp[path]?.length, path);
add("template/package-lock.json");
for (const name of required) {
  const model = parse(files["models/olc_" + name + ".yaml"].toString());
  assert.equal(model.code, "olc_" + name);
  const codes = new Set();
  function check(fields) {
    for (const field of fields) {
      assert.ok(!codes.has(field.code) && /^[a-z][a-z0-9_]*$/.test(field.code));
      codes.add(field.code);
      if (field.fields) check(field.fields);
      if (field.fieldType === "ENUM")
        assert.ok(field.fieldConfig.options.length);
    }
  }
  check(model.fields);
}
assert.equal(
  parse(files["search/course.yaml"].toString()).taxonomy.code,
  "olc_subject",
);
assert.equal(manifest.templateRuntime.type, "REACT");
assert.ok(files["template/src/theme.css"]);
const hash = (data) =>
  "sha256:" + createHash("sha256").update(data).digest("hex");
manifest.checksums = Object.fromEntries(
  Object.entries(files).map(([p, b]) => [p, hash(b)]),
);
// Keep the canonical form identical to SitePackageSignature.canonicalize.
function sorted(value) {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sorted(value[k])]),
    );
  return value;
}
const secret = process.env.POWERCMS_PKG_SIGNING_KEY_DEV;
if (secret?.trim()) {
  const canonical = JSON.stringify(sorted(manifest));
  manifest.signature = {
    algorithm: "hmac-sha256",
    keyId: process.env.OLC_KEY_ID || "dev-2026",
    manifestDigest: hash(canonical),
    value: createHmac("sha256", secret).update(canonical).digest("hex"),
  };
} else console.warn("未提供签名密钥，输出未签名包。ENFORCE 环境需可信签名。");
const archive = zipSync({
  "site-package.yaml": Buffer.from(stringify(manifest, { lineWidth: 0 })),
  ...files,
});
const unpacked = unzipSync(archive);
for (const [p, digest] of Object.entries(manifest.checksums))
  assert.equal(hash(unpacked[p]), digest);
writeFileSync("react-olc-webapp.zip", zipSync(webapp));
writeFileSync(process.env.OLC_PACKAGE_PATH || "react-olc.zip", archive);
console.log(
  "七个模型、分类根定义、React 入口、主题和结业规则检查通过。已校验 " +
    Object.keys(files).length +
    " 个文件的 SHA-256。",
);
