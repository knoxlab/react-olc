/// <reference types="vite/client" />
declare global {
  interface Window {
    __POWERCMS_SITE_KEY__?: string;
    __POWERCMS_SITE_ID__?: string;
    __POWERCMS_API_BASE__?: string;
  }
}
export type Chapter = {
  id: string;
  title: string;
  kind: string;
  seconds: number;
  trial?: boolean;
  subtitles?: boolean;
};
export type Course = {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  cover: string;
  subject: string;
  level: string;
  tags: string[];
  teachers: string[];
  profiles?: { name: string; bio: string }[];
  chapters: Chapter[];
  conditions: string;
  featured: boolean;
  updated: string;
  criteria?: string[];
  ratings?: Record<string, number>;
};
export type Study = {
  id: string;
  progress: number;
  last: string;
  chapter: string;
  completed: boolean;
  favorite: boolean;
  enrolled: boolean;
  done: string[];
};
export type Space = {
  courses: Study[];
  hours: number;
  tasks: {
    course: string;
    id: string;
    kind: "quiz" | "assignment";
    title: string;
    due: string;
  }[];
  grades: { title: string; score: number; status: string }[];
  certificates: {
    title: string;
    number: string;
    date: string;
    issuer: string;
    revoked: boolean;
    pdf: string;
    preview: string;
  }[];
};
export type Row = {
  id: string;
  title: string;
  updatedAt: string;
  fields?: Record<string, unknown>;
  [key: string]: unknown;
};
export function mapCatalog(
  courses: Row[],
  people: Row[],
  chapters: Row[],
): Course[] {
  const index = (rows: Row[]) =>
    new Map(rows.map((r) => [r.id, { ...r, ...r.fields } as Row]));
  const teachers = index(people),
    lessons = index(chapters);
  return courses.map((row) => {
    const f = { ...row, ...row.fields } as Row;
    const refs = (key: string, field: string, map: Map<string, Row>) =>
      Array.isArray(f[key])
        ? f[key].flatMap(
            (item) =>
              map.get(
                item[field]?.contentId || item[field]?.id || item[field],
              ) ?? [],
          )
        : [];
    const cover = f.cover_s as { url?: string };
    return {
      id: row.id,
      title: row.title,
      subtitle: String(f.subtitle_s || ""),
      summary: String(f.summary_t || ""),
      cover: typeof cover === "string" ? cover : cover?.url || "",
      subject: String(f.subject_s || ""),
      level: String(f.level_s || ""),
      tags: Array.isArray(f.skills_ss) ? f.skills_ss.map(String) : [],
      conditions: String(f.conditions_t || "登录后选课"),
      featured: f.featured_b === true,
      updated: row.updatedAt,
      profiles: refs("instructors", "instructor_s", teachers).map((t) => ({
        name: t.title,
        bio: String(t.bio_t || ""),
      })),
      teachers: refs("instructors", "instructor_s", teachers).map(
        (t) => t.title,
      ),
      chapters: refs("chapters", "chapter_s", lessons).map((t) => ({
        id: t.id,
        title: t.title,
        kind: String(t.kind_s),
        seconds: Number(t.duration_i) || 0,
        trial: t.trial_b === true,
        subtitles: !!(t.captions_s || t.transcript_t),
      })),
    };
  });
}
export const site = () =>
  window.__POWERCMS_SITE_ID__ || import.meta.env.VITE_SITE_ID || "";
export const siteKey = () =>
  window.__POWERCMS_SITE_KEY__ || import.meta.env.VITE_SITE_KEY || "react-olc";

// randomUUID is restricted to secure contexts. getRandomValues also works
// on HTTP demo deployments. These IDs identify events, never users.
export function eventId(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (b, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + b.toString(16).padStart(2, "0"),
  ).join("");
}
export const base = () => window.__POWERCMS_API_BASE__ || "/api/v1";
export const enc = encodeURIComponent;
export const lms = () => "/frontend/sites/" + enc(site()) + "/learning";
export class Failure extends Error {
  constructor(
    public status: number,
    public detail?: string,
  ) {
    super(
      (
        {
          401: "请先登录前台会员账号",
          403: "无权访问，请联系站点管理员",
          404: "内容不存在或已下架",
          409: "状态已变更，请刷新后重试",
          413: "附件超过大小限制",
          422: "提交内容未通过校验，请检查格式和截止时间",
          429: "操作过于频繁，请稍后再试",
        } as Record<number, string>
      )[status] || "服务暂不可用，请检查网络或稍后重试",
    );
  }
}
export async function request<T>(
  path: string,
  body?: unknown,
  key?: string,
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  const post = body !== undefined;
  if (post) {
    headers.set("Idempotency-Key", key ?? eventId());
    if (!(body instanceof FormData))
      headers.set("Content-Type", "application/json");
    const token = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1];
    if (token) headers.set("X-XSRF-TOKEN", decodeURIComponent(token));
  }
  const res = await fetch(base() + path, {
    method: post ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers,
    body: body instanceof FormData ? body : JSON.stringify(body),
    keepalive: path.endsWith("/collect"),
  });
  if (!res.ok) {
    let detail: string | undefined;
    if (
      [400, 401, 403, 409, 422].includes(res.status) &&
      (path.endsWith("/member-registration") || path === "/auth/frontend/login")
    ) {
      const body = await res.json().catch(() => null);
      if (typeof body?.message === "string")
        detail = body.message.slice(0, 220);
    }
    throw new Failure(res.status, detail);
  }
  return res.status === 204 ? (undefined as T) : await res.json();
}
export async function catalog() {
  if (!site()) throw Error("尚未绑定站点，请配置 PowerCMS 站点 ID");
  if (import.meta.env.VITE_CATALOG === "learning")
    return request<Course[]>(lms() + "/catalog");
  const query = (name: string) =>
    request<Row[]>(
      "/delivery/sites/" +
        enc(site()) +
        "/contents/query?status=PUBLISHED&forViewer=true&limit=50&orderBy=updatedAt&contentType=olc_" +
        name,
    );
  return mapCatalog(
    ...(await Promise.all([
      query("course"),
      query("instructor"),
      query("chapter"),
    ])),
  );
}
export function safeUrl(value: string) {
  return value && /^(https?:\/\/|\/(?![\/\\])|\.\/)/i.test(value)
    ? value
    : undefined;
}
export const duration = (c: Course) =>
  c.chapters.reduce((n, x) => n + x.seconds, 0);
export const time = (seconds: number) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
export const message = (e: unknown) =>
  e instanceof Failure ? e.message : "网络异常或服务尚未配置，请稍后重试";
export const href = (path: string) => "?p=" + encodeURIComponent(path);
export const registerLink = (next = "") =>
  href("login") +
  "&mode=register" +
  (next.startsWith("?") ? "&next=" + enc(next) : "");
export const detail = (c: Course) => href("course/" + c.id);
export const study = (c: Course, id?: string) =>
  href("learn/" + c.id + "/" + (id || c.chapters[0]?.id || ""));

export const draftPrefix = "olc:quiz:v1:";
export function clearQuizDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(draftPrefix)) sessionStorage.removeItem(key);
    }
  } catch {
    /* Web storage is disabled. */
  }
}
