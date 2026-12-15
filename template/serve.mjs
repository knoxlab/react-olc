// Place behind the site's reverse proxy. The public feed never receives client cookies.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { render, sitemap } from "./ssr/render.js";
const { PUBLIC_FEED, PUBLIC_URL, PORT = 4174 } = process.env;
if (!PUBLIC_FEED || !PUBLIC_URL)
  throw Error("请配置 PUBLIC_FEED 和 PUBLIC_URL");
const base = new URL(PUBLIC_URL);
const template = readFileSync("dist/index.html", "utf8");
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Cookie");
  try {
    const path = new URL(req.url, base).pathname;
    if (
      path.startsWith(base.pathname + "assets/") &&
      /^[\w-]+\.(js|css|svg)$/.test(path.slice(base.pathname.length + 7))
    ) {
      res.setHeader(
        "Content-Type",
        path.endsWith(".svg")
          ? "image/svg+xml"
          : path.endsWith(".js")
            ? "text/javascript"
            : "text/css",
      );
      return res.end(readFileSync("dist/assets/" + path.split("/").pop()));
    }
    if (path === "/robots.txt" || path === base.pathname + "robots.txt")
      return res.end(
        "User-agent: *\nAllow: /\nSitemap: " + base.href + "sitemap.xml",
      );
    const response = await fetch(PUBLIC_FEED, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error();
    const feed = await response.json();
    if (path === "/sitemap.xml" || path === base.pathname + "sitemap.xml") {
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      return res.end(sitemap(base.href, feed));
    }
    const { html, status } = render(template, base.href, req.url, feed);
    res.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  } catch (e) {
    if (e.code === "ENOENT") {
      res.writeHead(404);
      return res.end("资源不存在");
    }
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("课程服务暂不可用");
  }
}).listen(Number(PORT), "127.0.0.1");
