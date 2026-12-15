import { renderToStaticMarkup } from "react-dom/server";
import { selectCourses } from "./catalog";
import { App } from "./App";
import { type Course, duration, detail, safeUrl } from "./api";

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function render(
  template: string,
  base: string,
  url: string,
  feed: (Course & { public?: boolean })[],
) {
  const list = feed.filter((x) => x.public === true);
  const { searchParams: params, pathname } = new URL(url, base);
  const route = params.get("p") || "home";
  const course = list.find((c) => "course/" + c.id === route);
  const known =
    [
      "home",
      "catalog",
      "search",
      "teachers",
      "help",
      "login",
      "verify",
      "mine",
      "records",
      "certificates",
    ].includes(route) ||
    /^(learn|quiz|assignment)\/[\w-]+\/[\w-]+$/.test(route);
  const missing = pathname !== new URL(base).pathname || (!course && !known);
  if (missing)
    return {
      status: 404,
      html:
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>页面不存在 · 课程学习中心</title></head><body><main><h1>404 · 页面不存在或已下架</h1><a href="' +
        escape(base) +
        '">返回课程学习中心</a></main></body></html>',
    };
  const indexable =
    !!course || ["home", "catalog", "teachers", "help"].includes(route);
  const canonical = new URL(base);
  if (route !== "home") canonical.searchParams.set("p", route);
  if (route === "catalog") {
    for (const key of ["subject", "level", "tag"])
      if (params.get(key)) canonical.searchParams.set(key, params.get(key)!);
    const { page } = selectCourses(list, params);
    if (page > 1) canonical.searchParams.set("page", String(page));
  }
  const title =
    (route === "login" && params.get("mode") === "register" && "会员注册") ||
    course?.title ||
    (route === "catalog" && params.get("subject")) ||
    (
      {
        catalog: "课程中心",
        search: "课程搜索",
        teachers: "讲师介绍",
        help: "帮助中心",
      } as Record<string, string>
    )[route] ||
    "课程学习中心";
  const description = course?.summary || "浏览分类课程、讲师和学习资源";
  const cover = safeUrl(course?.cover || "");
  const image = cover ? new URL(cover, base).href : "";
  const metadata = [
    ["title", title],
    ["description", description],
    ["image", image],
  ]
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        '<meta property="og:' +
        k +
        '" content="' +
        escape(v) +
        '"><meta name="twitter:' +
        k +
        '" content="' +
        escape(v) +
        '">',
    )
    .join("");
  const json = course
    ? JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Course",
        name: title,
        description,
        image,
        provider: { "@type": "Organization", name: "课程学习中心" },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "online",
          courseWorkload: "PT" + duration(course) + "S",
          instructor: course.teachers.map((name) => ({
            "@type": "Person",
            name,
          })),
        },
      }).replaceAll("<", "\\u003c")
    : "";
  const head =
    "<title>" +
    escape(title) +
    '</title><meta name="description" content="' +
    escape(description) +
    '"><link rel="canonical" href="' +
    escape(canonical.href) +
    '"><meta name="twitter:card" content="summary_large_image">' +
    metadata +
    (json ? '<script type="application/ld+json">' + json + "</script>" : "");
  const html = template
    .replace(/<title>.*?<\/title>/, () => head)
    .replace("noindex,follow", indexable ? "index,follow" : "noindex,follow")
    .replace(
      '<div id="root"></div>',
      () =>
        '<div id="root">' +
        renderToStaticMarkup(<App params={params} list={list} />) +
        "</div>",
    );
  return { html, status: 200 };
}
export function sitemap(base: string, feed: (Course & { public?: boolean })[]) {
  const list = feed.filter((c) => c.public === true);
  const urls = [
    base,
    "?p=catalog",
    ...new Set(
      list.map((c) => "?p=catalog&subject=" + encodeURIComponent(c.subject)),
    ),
    ...list.map(detail),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    urls
      .map(
        (path) =>
          "<url><loc>" + escape(new URL(path, base).href) + "</loc></url>",
      )
      .join("") +
    "</urlset>"
  );
}
