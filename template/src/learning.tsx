import { useEffect, useRef, useState } from "react";
import {
  type Course,
  type Study,
  eventId,
  draftPrefix,
  Failure,
  detail,
  study,
  enc,
  lms,
  siteKey,
  request,
  message,
  safeUrl,
  time,
  href,
} from "./api";
import { Empty, Icon, Loading } from "./ui";

export function Remote<T>({
  path,
  children,
}: {
  path: string;
  children: (data: T) => React.ReactNode;
}) {
  const [data, set] = useState<T>(),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    request<T>(path)
      .then((x) => {
        if (active) set(x);
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [path]);
  return error ? (
    <Empty error>
      {error} <button onClick={() => location.reload()}>重试</button>
    </Empty>
  ) : data ? (
    children(data)
  ) : (
    <Loading />
  );
}
type Lesson = {
  body?: string;
  html?: string;
  url?: string;
  captions?: string;
  transcript?: string;
  qualities?: Record<string, string>;
  completion?: string;
  seconds?: number;
};
function Player({
  lesson,
  id,
  poster,
}: {
  lesson: Lesson;
  id: string;
  poster: string;
}) {
  const [resume, set] = useState<number>(),
    [warning, warn] = useState("");
  useEffect(() => {
    let active = true;
    request<{ resumeMs: number }>("/frontend/me/progress?contentId=" + enc(id))
      .then((p) => {
        if (active) set(p.resumeMs);
      })
      .catch(() => {
        if (active) {
          warn("未读取到会员断点，将从头播放");
          set(0);
        }
      });
    return () => {
      active = false;
    };
  }, [id]);
  return resume === undefined ? (
    <p>正在读取断点…</p>
  ) : (
    <>
      {warning && <p role="status">{warning}</p>}
      <Video lesson={lesson} id={id} poster={poster} resume={resume} />
    </>
  );
}
function Video({
  lesson,
  id,
  poster,
  resume,
}: {
  lesson: Lesson;
  id: string;
  poster: string;
  resume: number;
}) {
  const ref = useRef<HTMLVideoElement>(null),
    position = useRef(resume);
  const [src, change] = useState(lesson.url),
    [feedback, set] = useState("已取回断点 " + time(Math.floor(resume / 1000)));
  useEffect(() => {
    const video = ref.current!;
    const playSessionId = eventId(),
      sessionStartedAt = new Date().toISOString();
    let started = false,
      last = 0,
      farthest = 0,
      sending = false;
    const pending: object[] = [];
    async function flush() {
      if (sending) return;
      sending = true;
      try {
        while (pending.length) {
          await request("/delivery/analytics/collect", {
            siteKey: siteKey(),
            events: [pending[0]],
          });
          pending.shift();
          set("学习进度已上报");
        }
      } catch {
        set("进度暂未同步，将自动重试");
      } finally {
        sending = false;
      }
    }
    function report(type: string, reason?: string) {
      const now = Date.now(),
        playPositionMs = Math.round(video.currentTime * 1000);
      farthest = Math.max(farthest, playPositionMs);
      pending.push({
        eventId: eventId(),
        type,
        occurredAt: new Date().toISOString(),
        sessionStartedAt,
        sessionId: playSessionId,
        visitorId: playSessionId,
        playSessionId,
        contentId: id,
        routePath: location.pathname,
        playPositionMs,
        playDeltaMs: last ? Math.min(15000, now - last) : 0,
        videoDurationMs: Math.round(video.duration * 1000) || 0,
        farthestMs: farthest,
        endReason: reason,
      });
      last = now;
      void flush();
    }
    function start() {
      if (!started) {
        report("VIDEO_PLAY");
        started = true;
      }
      last = Date.now();
    }
    function pause() {
      if (last) report("VIDEO_HEARTBEAT");
      last = 0;
    }
    function end() {
      if (started) {
        pause();
        report("VIDEO_END", video.ended ? "ended" : "exit");
        started = false;
        last = 0;
      }
    }
    const timer = setInterval(() => {
      if (last) report("VIDEO_HEARTBEAT");
      else void flush();
    }, 10000);
    video.addEventListener("playing", start);
    video.addEventListener("pause", pause);
    video.addEventListener("waiting", pause);
    video.addEventListener("ended", end);
    window.addEventListener("pagehide", end);
    return () => {
      clearInterval(timer);
      end();
      window.removeEventListener("pagehide", end);
      video.removeEventListener("playing", start);
      video.removeEventListener("pause", pause);
      video.removeEventListener("waiting", pause);
      video.removeEventListener("ended", end);
    };
  }, [id]);
  return (
    <>
      <video
        controls
        playsInline
        ref={ref}
        poster={safeUrl(poster)}
        src={safeUrl(src || "")}
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = position.current / 1000;
        }}
        onError={() => set("视频暂不可用，请稍后刷新或联系讲师")}
      >
        {lesson.captions && (
          <track
            kind="captions"
            srcLang="zh"
            label="中文"
            src={safeUrl(lesson.captions)}
            default
          />
        )}
      </video>
      <div className="notice" role="status">
        {feedback}{" "}
        {Object.entries(lesson.qualities || {}).map(([k, url]) => (
          <button
            key={k}
            onClick={() => {
              position.current = ref.current!.currentTime * 1000;
              change(url);
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {lesson.transcript && (
        <details>
          <summary>查看文字稿</summary>
          {lesson.transcript}
        </details>
      )}
    </>
  );
}
function Reader({ lesson, path }: { lesson: Lesson; path: string }) {
  const [feedback, set] = useState(""),
    [done, mark] = useState(false);
  const bottom = useRef<HTMLDivElement>(null),
    busy = useRef(false),
    key = useRef(eventId());
  async function complete() {
    if (busy.current) return;
    busy.current = true;
    try {
      await request(path + "/complete", {}, key.current);
      mark(true);
      set("已标记完成");
    } catch (e) {
      set(message(e));
      busy.current = false;
    }
  }
  useEffect(() => {
    if (lesson.completion === "停留") {
      const timer = setTimeout(complete, (lesson.seconds || 60) * 1000);
      return () => clearTimeout(timer);
    }
    if (lesson.completion === "到底") {
      const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) void complete();
      });
      observer.observe(bottom.current!);
      return () => observer.disconnect();
    }
  }, []);
  return (
    <>
      <article>{lesson.body}</article>
      {lesson.html && (
        <iframe
          title="图文正文"
          sandbox=""
          srcDoc={
            '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src https: data:; style-src &apos;unsafe-inline&apos;"><style>body{background:white;line-height:1.8}img{max-width:100%}</style>' +
            lesson.html
          }
        />
      )}
      {lesson.url && (
        <>
          <iframe sandbox="" title="文档预览" src={safeUrl(lesson.url)} />
          <a href={safeUrl(lesson.url)}>打开原文档</a>
        </>
      )}
      <div ref={bottom} role="status">
        {feedback || "完成方式 · " + (lesson.completion || "手动")}
      </div>
      {(!lesson.completion || lesson.completion === "手动" || feedback) && (
        <button disabled={done} onClick={complete}>
          标记完成
        </button>
      )}
    </>
  );
}
export function Learn({ c, id, s }: { c: Course; id: string; s?: Study }) {
  const index = c.chapters.findIndex((x) => x.id === id),
    x = c.chapters[index];
  if (!x) return <Empty error>章节已下架</Empty>;
  const path = lms() + "/courses/" + enc(c.id) + "/chapters/" + enc(id);
  return (
    <main className="sidebar classroom">
      <section>
        <Remote<Lesson> path={path}>
          {(lesson) =>
            x.kind === "视频" ? (
              safeUrl(lesson.url || "") ? (
                <Player id={id} lesson={lesson} poster={c.cover} />
              ) : (
                <Empty>视频正在处理，请稍后重试</Empty>
              )
            ) : (
              <Reader lesson={lesson} path={path} />
            )
          }
        </Remote>
        <h2>
          {index + 1}. {x.title}
        </h2>
        <p>
          {c.title} · {x.kind} · {time(x.seconds)}
        </p>
        <div className="between">
          <a href={index ? study(c, c.chapters[index - 1].id) : detail(c)}>
            <Icon name="back" /> {index ? "上一节" : "课程详情"}
          </a>
          <a
            className="primary"
            href={
              index + 1 < c.chapters.length
                ? study(c, c.chapters[index + 1].id)
                : href("mine")
            }
          >
            {index + 1 < c.chapters.length ? "下一节" : "我的学习"}{" "}
            <Icon name="arrow" />
          </a>
        </div>
      </section>
      <aside>
        <details open>
          <summary>章节目录</summary>
          <p>
            已完成 {s?.done.length || 0} / {c.chapters.length} 节
          </p>
          <progress value={s?.progress || 0} max="100" />
          {c.chapters.map((item, i) => (
            <a
              className={i === index ? "selected" : ""}
              key={item.id}
              href={study(c, item.id)}
            >
              <Icon name={s?.done.includes(item.id) ? "check" : "circle"} />　
              {i + 1}. {item.title}
            </a>
          ))}
        </details>
      </aside>
    </main>
  );
}
type Answers = Record<string, string[]>;
type Draft = {
  attemptId: string;
  startKey: string;
  submitKey: string;
  questionId: string;
  answers: Answers;
  end: number;
};

function readDraft(key: string): Draft | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (
      value &&
      typeof value.attemptId === "string" &&
      typeof value.startKey === "string" &&
      typeof value.submitKey === "string" &&
      Number.isFinite(value.end) &&
      value.answers &&
      Object.values(value.answers).every(
        (a) => Array.isArray(a) && a.every((x) => typeof x === "string"),
      )
    )
      return value;
  } catch {
    /* Ignore unreadable drafts. */
  }
}
function storeDraft(key: string, value?: Draft) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

type Attempt = {
  answers?: Answers;
  id: string;
  deadline: string;
  serverTime: string;
  questions: {
    id: string;
    stem: string;
    kind: string;
    options?: string[];
    points: number;
  }[];
};
function Answer({
  attempt,
  path,
  storageKey,
  startKey,
  draft,
}: {
  attempt: Attempt;
  path: string;
  storageKey: string;
  startKey: string;
  draft?: Draft;
}) {
  const [index, go] = useState(
    Math.max(
      0,
      attempt.questions.findIndex((q) => q.id === draft?.questionId),
    ),
  );
  const [answers, save] = useState<Answers>(() => {
    const merged = { ...attempt.answers, ...draft?.answers };
    return Object.fromEntries(
      attempt.questions
        .filter((q) => Array.isArray(merged[q.id]))
        .map((q) => [q.id, merged[q.id]]),
    );
  });
  const [result, show] = useState(""),
    [error, fail] = useState(""),
    [storageError, warn] = useState(false);
  const [end] = useState(() =>
    Math.min(
      draft?.end ?? Infinity,
      Date.now() +
        Date.parse(attempt.deadline) -
        Date.parse(attempt.serverTime),
    ),
  );
  const [left, tick] = useState(
    Math.max(0, Math.ceil((end - Date.now()) / 1000)),
  );
  const key = useRef(draft?.submitKey ?? eventId()),
    busy = useRef(false),
    [sending, lock] = useState(false);
  const q = attempt.questions[index],
    selected = answers[q.id] || [];
  function persist(values: Answers, position: number) {
    warn(
      !storeDraft(storageKey, {
        attemptId: attempt.id,
        startKey,
        submitKey: key.current,
        answers: values,
        questionId: attempt.questions[position].id,
        end,
      }),
    );
  }
  function change(values: Answers) {
    persist(values, index);
    save(values);
  }
  function navigate(position: number) {
    if (busy.current) return;
    persist(answers, position);
    go(position);
  }
  useEffect(() => {
    persist(answers, index);
  }, []);
  async function submit() {
    if (busy.current) return;
    busy.current = true;
    lock(true);
    try {
      const r = await request<{ score?: number; status: string }>(
        path + "/" + enc(attempt.id) + "/submit",
        { answers },
        key.current,
      );
      storeDraft(storageKey);
      show(
        "已交卷 · " +
          r.status +
          (r.score != null ? " · " + r.score + " 分" : ""),
      );
    } catch (e) {
      fail(message(e));
      busy.current = false;
      lock(false);
    }
  }
  useEffect(() => {
    if (result) return;
    const t = setInterval(
      () => tick(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      1000,
    );
    return () => clearInterval(t);
  }, [end, result]);
  useEffect(() => {
    if (!left && !result) void submit();
  }, [left]);
  if (result)
    return (
      <Empty success>
        {result} <a href={href("records")}>查看成绩</a>
      </Empty>
    );
  return (
    <main className="wrap sidebar">
      <div>
        <p className="between">
          第 {index + 1} / {attempt.questions.length} 题{" "}
          <b className="danger">
            <Icon name="clock" /> 剩余 {time(left)}
          </b>
        </p>
        {storageError && (
          <p role="alert">浏览器无法保存本次作答，请在当前页面完成交卷。</p>
        )}
        <fieldset className="box" disabled={!left || sending}>
          <legend>
            {q.kind} · {q.points} 分
          </legend>
          <h2>{q.stem}</h2>
          {q.options?.length ? (
            q.options.map((o, i) => (
              <label
                key={i}
                className={"box " + (selected.includes(o) ? "selected" : "")}
              >
                <input
                  type={q.kind === "多选" ? "checkbox" : "radio"}
                  name={q.id}
                  checked={selected.includes(o)}
                  onChange={(e) =>
                    change({
                      ...answers,
                      [q.id]:
                        q.kind === "多选"
                          ? e.target.checked
                            ? [...selected, o]
                            : selected.filter((x) => x !== o)
                          : [o],
                    })
                  }
                />{" "}
                {o}
              </label>
            ))
          ) : (
            <textarea
              aria-label="作答"
              value={selected[0] || ""}
              onChange={(e) => change({ ...answers, [q.id]: [e.target.value] })}
            />
          )}
        </fieldset>
        <div className="between">
          <button disabled={!index} onClick={() => navigate(index - 1)}>
            <Icon name="back" /> 上一题
          </button>
          <button
            className="primary"
            disabled={index === attempt.questions.length - 1}
            onClick={() => navigate(index + 1)}
          >
            下一题 <Icon name="arrow" />
          </button>
        </div>
      </div>
      <aside className="muted">
        <h3>答题卡</h3>
        {attempt.questions.map((item, i) => (
          <button
            key={item.id}
            className={
              i === index
                ? "selected"
                : answers[item.id]?.some(Boolean)
                  ? "primary"
                  : ""
            }
            onClick={() => navigate(i)}
          >
            {i + 1}
          </button>
        ))}
        <p>
          已答 {Object.values(answers).filter((v) => v.some(Boolean)).length} /{" "}
          {attempt.questions.length} 题
        </p>
        <button
          disabled={sending}
          className="primary"
          onClick={() => {
            if (!left || confirm("确认交卷？提交后不能修改。")) void submit();
          }}
        >
          交卷并查看结果
        </button>
        <p role="alert">{error}</p>
      </aside>
    </main>
  );
}
export function Quiz({ path, username }: { path: string; username: string }) {
  const storageKey = draftPrefix + JSON.stringify([username, path]);
  const [previous] = useState(() => readDraft(storageKey));
  const [attempt, set] = useState<Attempt>();
  const [status, update] = useState("");
  const key = useRef(previous?.startKey ?? eventId());
  const busy = useRef(false);
  async function begin() {
    if (busy.current) return;
    busy.current = true;
    update("正在开始…");
    try {
      const next = await request<Attempt>(path, {}, key.current);
      if (
        !next.id ||
        !next.questions?.length ||
        !Number.isFinite(
          Date.parse(next.deadline) - Date.parse(next.serverTime),
        )
      )
        throw Error();
      set(next);
    } catch (e) {
      if (
        e instanceof Failure &&
        [401, 403, 404, 409, 410].includes(e.status)
      ) {
        storeDraft(storageKey);
        key.current = eventId();
      }
      update(message(e));
    } finally {
      busy.current = false;
    }
  }
  // Reuse the start key and require fresh authorization before restoring answers.
  useEffect(() => {
    if (previous) void begin();
  }, [previous]);
  if (attempt)
    return (
      <Answer
        attempt={attempt}
        path={path}
        storageKey={storageKey}
        startKey={key.current}
        draft={
          previous?.attemptId === attempt.id &&
          previous.startKey === key.current
            ? previous
            : undefined
        }
      />
    );
  return (
    <main className="wrap">
      <h1>章节测验</h1>
      <p>开始后计时，到时自动交卷。截止时间以服务器为准。</p>
      <button
        disabled={status === "正在开始…"}
        className="primary"
        onClick={begin}
      >
        {previous && key.current === previous.startKey
          ? "恢复作答"
          : "开始作答"}
      </button>
      <p role="status">{status}</p>
    </main>
  );
}
type Task = {
  title: string;
  description: string;
  deadline: string;
  formats: string[];
  maxMB: number;
  allowed: boolean;
  template?: string;
  history: { date: string; status: string; comment: string; score?: number }[];
};
export function Assignment({ path }: { path: string }) {
  const [status, set] = useState(""),
    [busy, lock] = useState(false),
    key = useRef(eventId());
  return (
    <Remote<Task> path={path}>
      {(task) => (
        <main className="wrap">
          <h1>作业 · {task.title}</h1>
          <p className="danger">
            截止时间 {new Date(task.deadline).toLocaleString("zh-CN")}
          </p>
          <section className="muted">
            <h3>作业要求</h3>
            <article>{task.description}</article>
            {task.template && <a href={safeUrl(task.template)}>下载模板</a>}
          </section>
          <form
            className="box"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget),
                file = data.get("file") as File;
              if (!file.size) data.delete("file");
              if (!file.size && !String(data.get("text")).trim())
                return set("请填写正文或上传附件");
              if (
                file.size &&
                (file.size > task.maxMB * 1048576 ||
                  !task.formats.some((x) =>
                    file.name.toLowerCase().endsWith(x.toLowerCase()),
                  ))
              )
                return set("附件格式或大小不符合要求");
              lock(true);
              set("正在提交…");
              try {
                await request(path + "/submissions", data, key.current);
                set("提交成功，请等待批改");
                location.reload();
              } catch (e) {
                set(message(e));
                lock(false);
              }
            }}
          >
            <label>
              文字内容
              <textarea name="text" disabled={!task.allowed} />
            </label>
            <label className="upload">
              <Icon name="upload" />
              附件上传 · {task.formats.join(" / ")} · ≤ {task.maxMB} MB
              <input
                disabled={!task.allowed}
                type="file"
                name="file"
                accept={task.formats.join(",")}
              />
            </label>
            <button disabled={busy || !task.allowed} className="primary">
              {task.allowed ? "提交作业" : "已截止或次数用尽"}
            </button>
            <p role="status">{status}</p>
          </form>
          <h2>提交记录</h2>
          {task.history.map((h, i) => (
            <div className="box" key={i}>
              {h.date} · {h.status} {h.score} <p>{h.comment}</p>
            </div>
          ))}
        </main>
      )}
    </Remote>
  );
}
