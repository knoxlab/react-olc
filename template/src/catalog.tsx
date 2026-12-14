import { Icon, Guide, Empty, Search } from "./ui";
import { useState } from "react";
import {
  type Course,
  type Space,
  type Study,
  detail,
  duration,
  time,
  href,
  study,
  safeUrl,
  request,
  lms,
  enc,
  message,
} from "./api";

export function Cover({ course: c }: { course: Course }) {
  const [failed, fail] = useState(false);
  return safeUrl(c.cover) && !failed ? (
    <img
      className="cover"
      alt={c.title}
      src={c.cover}
      onError={() => fail(true)}
    />
  ) : (
    <div className="cover art" aria-hidden="true">
      <svg viewBox="0 0 400 225">
        <g fill="none" stroke="currentColor">
          {Array.from({ length: 17 }, (_, i) => (
            <path
              key={i}
              d={`M-10 ${110 + i * 6} Q 110 ${220 - i * 15} 205 110 T 420 ${50 + i * 7}`}
            />
          ))}
        </g>
      </svg>
      <span>{c.subject}</span>
    </div>
  );
}
export function Card({ c, s }: { c: Course; s?: Study }) {
  return (
    <a className="card" href={s?.enrolled ? study(c, s.chapter) : detail(c)}>
      <Cover course={c} />
      <div className="info">
        {c.featured && <small className="pill">推荐</small>}{" "}
        <small>{c.level}</small>
        <h3>{c.title}</h3>
        <p>{[c.teachers.join("、"), c.subject].filter(Boolean).join(" · ")}</p>
        {s?.enrolled ? (
          <>
            <progress max="100" value={s.progress} />
            <p>
              {s.progress}% · {s.completed ? "已完成" : "继续学习"}{" "}
              {c.chapters.find((x) => x.id === s.chapter)?.title} {s.last}
            </p>
          </>
        ) : (
          <small className="facts">
            <span>
              <Icon name="book" /> {c.chapters.length} 节
            </span>
            <span>
              <Icon name="clock" /> {Math.ceil(duration(c) / 60)} 分钟
            </span>
            {c.tags.length > 0 && <span>{c.tags.join(" / ")}</span>}
          </small>
        )}
      </div>
    </a>
  );
}
export function Home({
  list,
  space,
  username,
}: {
  list: Course[];
  space?: Space;
  username?: string;
}) {
  const featured = list.filter((c) => c.featured).slice(0, 4);
  const recommendedIds = new Set(featured.map((c) => c.id));
  const latest = list
    .filter((c) => !recommendedIds.has(c.id))
    .sort((a, b) => (b.updated || "").localeCompare(a.updated || ""))
    .slice(0, 4);
  const groups = new Map<string, number>();
  for (const c of list) {
    const name = c.subject.split("/")[0];
    if (name) groups.set(name, (groups.get(name) || 0) + 1);
  }
  const recent = space?.courses
    .filter(
      (s) => s.enrolled && !s.completed && list.some((c) => c.id === s.id),
    )
    .slice(0, 2);
  const icons = ["play", "graph", "stack", "globe"] as const;
  function shelf(title: string, items: Course[]) {
    return (
      items.length > 0 && (
        <section>
          <h2>
            {title}
            <a href={href("catalog")}>
              全部课程 <Icon name="arrow" />
            </a>
          </h2>
          <div className="grid">
            {items.map((c) => (
              <Card key={c.id} c={c} />
            ))}
          </div>
        </section>
      )
    );
  }
  return (
    <main className="wrap home">
      <section className="welcome">
        <div>
          <h1>
            让每一次学习，
            <br />
            都成为<span>成长的起点</span>
          </h1>
          <p>
            探索优质课程，掌握实用技能，
            <wbr />
            记录你的每一步进步。
          </p>
          <div className="actions">
            <a
              className="primary"
              href={href(list.length ? "catalog" : username ? "mine" : "login")}
            >
              {list.length ? "浏览课程" : username ? "我的学习" : "登录学习"}{" "}
              <Icon name="arrow" />
            </a>
            <a className="outline" href={href("verify")}>
              <Icon name="shield" />
              证书验证
            </a>
          </div>
        </div>
        <img className="illustration" alt="" src="./assets/study.svg" />
      </section>
      {!!recent?.length && (
        <section>
          <h2>
            继续学习
            <a href={href("mine")}>
              查看我的课程 <Icon name="arrow" />
            </a>
          </h2>
          <div className="pair rows">
            {recent.map((s) => (
              <Card key={s.id} c={list.find((c) => c.id === s.id)!} s={s} />
            ))}
          </div>
        </section>
      )}
      {groups.size > 0 && (
        <section>
          <h2>按分类浏览</h2>
          <div className="grid categories">
            {Array.from(groups, ([name, count], i) => (
              <a
                className="box"
                key={name}
                href={href("catalog") + "&subject=" + enc(name)}
              >
                <span className="tile">
                  <Icon name={icons[i % 4]} />
                </span>
                <div>
                  <b>{name}</b>
                  <small>{count} 门课程</small>
                </div>
                <Icon name="arrow" />
              </a>
            ))}
          </div>
        </section>
      )}
      {shelf("推荐课程", featured)}
      {shelf("最新上线", latest)}
      {!list.length && (
        <section>
          <h2>课程中心</h2>
          <div className="coming box">
            <img src="./assets/soon.svg" alt="" />
            <div>
              <h3>课程即将上线</h3>
              <p>首批课程正在准备中，欢迎稍后回来查看。</p>
            </div>
          </div>
        </section>
      )}
      <Guide />
    </main>
  );
}
export function selectCourses(
  list: Course[],
  params: URLSearchParams,
  space?: Space,
) {
  const get = (key: string) => params.get(key) || "";
  const subject = get("subject"),
    status = get("status");
  const items = list.filter((c) => {
    const s = space?.courses.find((x) => x.id === c.id);
    return (
      (!subject ||
        c.subject === subject ||
        c.subject.startsWith(subject + "/")) &&
      (!get("tag") || c.tags.includes(get("tag"))) &&
      (!get("level") || c.level === get("level")) &&
      (!status ||
        (s?.enrolled && status === (s.completed ? "已完成" : "在学"))) &&
      [c.title, c.summary, ...c.teachers, ...c.tags]
        .join(" ")
        .toLowerCase()
        .includes(get("q").trim().toLowerCase())
    );
  });
  if (get("sort") === "时长") items.sort((a, b) => duration(a) - duration(b));
  if (get("sort") === "推荐")
    items.sort((a, b) => Number(b.featured) - Number(a.featured));
  const pages = Math.max(1, Math.ceil(items.length / 20)),
    page = Math.max(1, Math.min(pages, parseInt(get("page")) || 1));
  return {
    page,
    pages,
    total: items.length,
    results: items.slice((page - 1) * 20, page * 20),
  };
}
export function Catalog({
  list,
  params,
  space,
}: {
  list: Course[];
  params: URLSearchParams;
  space?: Space;
}) {
  const search = params.get("p") === "search";
  const { results, total, pages, page } = selectCourses(list, params, space);
  function link(k: string, v: string) {
    const next = new URLSearchParams(params);
    next.delete("page");
    if (v) next.set(k, v);
    else next.delete(k);
    return "?" + next;
  }
  const facet = (key: string, title: string, values: string[]) => (
    <div className={"muted filters " + key}>
      <h3>{title}</h3>
      {["", ...new Set(values.filter(Boolean))].map((v) => (
        <a
          key={v}
          className={(params.get(key) || "") === v ? "selected" : ""}
          href={link(key, v)}
        >
          {key === "subject" && v.includes("/")
            ? "　" + v.split("/").at(-1)
            : v || "全部"}
          {key === "subject"
            ? " (" +
              list.filter(
                (c) => !v || c.subject === v || c.subject.startsWith(v + "/"),
              ).length +
              ")"
            : ""}
        </a>
      ))}
    </div>
  );
  return (
    <main className="wrap">
      <p>
        <a href="?">首页</a> / 课程中心 / {search ? "课程搜索" : "分类浏览"}
      </p>
      {search && (
        <>
          <h1>搜索「{params.get("q")}」</h1>
          <Search q={params.get("q") || ""} />
        </>
      )}
      {!search && <h1>课程中心</h1>}
      <div className="columns">
        <aside>
          {facet(
            "subject",
            "学科分类",
            list
              .flatMap((c) =>
                c.subject
                  .split("/")
                  .map((_, i, a) => a.slice(0, i + 1).join("/")),
              )
              .sort(),
          )}
          {facet(
            "tag",
            "热门标签",
            list.flatMap((c) => c.tags),
          )}
          {facet(
            "level",
            "难度",
            list.map((c) => c.level),
          )}
          {space && facet("status", "学习状态", ["在学", "已完成"])}
        </aside>
        <section>
          <div className="between">
            <p>共 {total} 门课程</p>
            <select
              aria-label="排序"
              value={params.get("sort") || ""}
              onChange={(e) => location.assign(link("sort", e.target.value))}
            >
              <option value="">最新发布</option>
              <option>推荐</option>
              <option>时长</option>
            </select>
          </div>
          <div className={search ? "rows" : "results"}>
            {results.map((c) => (
              <Card key={c.id} c={c} />
            ))}
          </div>
          {!total && <Empty>未找到符合条件的课程</Empty>}
          {pages > 1 && (
            <div className="pager">
              {page > 1 && (
                <a href={link("page", String(page - 1))}>
                  <Icon name="back" /> 上一页
                </a>
              )}{" "}
              {page} / {pages}{" "}
              {page < pages && (
                <a href={link("page", String(page + 1))}>
                  下一页 <Icon name="arrow" />
                </a>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
export function Detail({
  c,
  s,
  login,
}: {
  c: Course;
  s?: Study;
  login: string;
}) {
  const [feedback, set] = useState(""),
    [busy, lock] = useState(false);
  async function act(action: string) {
    lock(true);
    try {
      await request(
        lms() + "/courses/" + enc(c.id) + "/" + action,
        action === "favorite" ? { active: !s?.favorite } : {},
      );
      if (action === "enroll") location.assign(study(c));
      else location.reload();
    } catch (e) {
      set(message(e));
      lock(false);
    }
  }
  const enroll = login ? (
    <a className="primary" href={login}>
      登录后选课
    </a>
  ) : s?.enrolled ? (
    <a className="primary" href={study(c, s.chapter)}>
      继续学习
    </a>
  ) : (
    <button
      className="primary"
      disabled={busy || !c.chapters.length}
      onClick={() => act("enroll")}
    >
      立即选课
    </button>
  );
  return (
    <>
      <section className="hero">
        <div className="wrap split">
          <div>
            <p>
              <a href={href("catalog")}>课程中心</a> / {c.subject}
            </p>
            <small className="pill">{c.level}</small> {c.tags.join("　")}
            <h1>{c.title}</h1>
            <p>{c.subtitle}</p>
            <b>{c.teachers.join("、")}</b>
            <p>
              {c.chapters.length} 节　·　{Math.ceil(duration(c) / 60)}{" "}
              分钟　·　更新于 {c.updated?.slice(0, 10)}
            </p>
            {enroll}{" "}
            {!login && (
              <button disabled={busy} onClick={() => act("favorite")}>
                {s?.favorite ? "取消收藏" : "收藏课程"}
              </button>
            )}
            <div role="status">{feedback}</div>
          </div>
          <Cover course={c} />
        </div>
      </section>
      <main className="wrap sidebar">
        <div>
          <nav>
            <a href="#intro">课程简介</a>
            <a href="#outline">章节目录</a>
            <a href={href("teachers")}>讲师介绍</a>
            <a href="#ratings">课程评价</a>
          </nav>
          <h2 id="intro">课程简介</h2>
          <p>{c.summary}</p>
          <h2 id="outline">章节目录（{c.chapters.length} 节）</h2>
          {c.chapters.map((x, i) => {
            const content = (
              <>
                <b>
                  {i + 1}. {x.title}
                </b>
                <small>
                  {x.kind} · {time(x.seconds)}{" "}
                  {x.kind === "视频" && !x.subtitles && "无字幕"}{" "}
                  {x.trial && "试学"}
                </small>
              </>
            );
            return s?.enrolled || x.trial ? (
              <a className="box between" key={x.id} href={study(c, x.id)}>
                {content}
              </a>
            ) : (
              <div className="box between" key={x.id}>
                {content}
              </div>
            );
          })}
          <h2 id="ratings">课程评价</h2>
          {c.ratings
            ? Object.entries(c.ratings).map(([k, v]) => (
                <b className="rating" key={k}>
                  {k} {v} / 5
                </b>
              ))
            : "暂无评价"}
        </div>
        <aside className="box">
          <h3>选课与结业</h3>
          <p>{c.conditions}</p>
          {c.criteria?.map((t) => (
            <p key={t}>
              <Icon name="check" /> {t}
            </p>
          ))}
          {enroll}
        </aside>
      </main>
    </>
  );
}
