import { useEffect, useState } from "react";
import { Failure, enc, href, message, request, site, siteKey } from "./api";
import { Icon } from "./ui";

type Field = {
  code: string;
  name: string;
  fieldType: string;
  required: boolean;
  helpText?: string;
  options?: string[];
};
type RegistrationForm = {
  siteKey: string;
  approval: "AUTO" | "REVIEW";
  fields: Field[];
};
type RegistrationResult = {
  username: string;
  status: "ACTIVE" | "PENDING";
  autoLogin: boolean;
};

class RegistrationError extends Error {}
function explain(e: unknown) {
  if (e instanceof RegistrationError) return e.message;
  if (e instanceof Failure && e.detail) return e.detail;
  return message(e);
}
function endpoint() {
  if (!site()) throw new RegistrationError("尚未绑定站点，请联系管理员。");
  return "/delivery/sites/" + enc(site()) + "/member-registration";
}
export async function signIn(username: string, password: string, next: string) {
  const session = await request<{ authenticated: boolean; loginMode: string }>(
    "/auth/frontend/login",
    { username, password, siteKey: siteKey() },
  );
  if (!session?.authenticated || session.loginMode !== "FRONTEND")
    throw new Error("登录未完成，请重新登录。");
  location.replace(next.startsWith("?") ? next : href("home"));
}
function ProfileInput({ field: f }: { field: Field }) {
  const name = "profile." + f.code;
  const props = { name, required: f.required };
  const options = f.options ?? [];
  const title = (
    <>
      {f.name}
      {f.required && (
        <span className="required" aria-hidden="true">
          {" "}
          *
        </span>
      )}
    </>
  );
  const hint = f.helpText && <small>{f.helpText}</small>;
  if (f.fieldType === "BOOLEAN")
    return (
      <label className="choice">
        <input type="checkbox" name={name} />
        {f.name}
        {hint}
      </label>
    );
  if (f.fieldType === "MULTI_ENUM" && options.length)
    return (
      <fieldset className="choices">
        <legend>{title}</legend>
        {options.map((o) => (
          <label key={o} className="choice">
            <input name={name} type="checkbox" value={o} />
            {o}
          </label>
        ))}
        {hint}
      </fieldset>
    );
  const type =
    (
      {
        DATE: "date",
        DATE_TIME: "datetime-local",
        INTEGER: "number",
        DECIMAL: "number",
      } as Record<string, string>
    )[f.fieldType] ||
    (f.code === "email_s" ? "email" : f.code === "phone_s" ? "tel" : "text");
  return (
    <label>
      {title}
      {f.fieldType === "ENUM" && options.length ? (
        <select {...props}>
          <option value="">请选择{f.name}</option>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : ["LONG_TEXT", "RICH_TEXT"].includes(f.fieldType) ? (
        <textarea {...props} />
      ) : (
        <input
          {...props}
          type={type}
          step={f.fieldType === "DECIMAL" ? "any" : undefined}
          autoComplete={
            type === "email"
              ? "email"
              : type === "tel"
                ? "tel"
                : f.code === "displayName_s"
                  ? "nickname"
                  : "off"
          }
          placeholder={
            f.fieldType === "MULTI_ENUM"
              ? "多项内容用逗号分隔"
              : f.code === "avatarUrl_s"
                ? "请输入头像图片地址"
                : "请输入" + f.name
          }
        />
      )}
      {hint}
    </label>
  );
}
function profile(data: FormData, fields: Field[]) {
  const result: Record<string, unknown> = Object.create(null);
  for (const f of fields) {
    const key = "profile." + f.code;
    if (f.fieldType === "BOOLEAN") {
      result[f.code] = data.has(key);
      continue;
    }
    const values = data
      .getAll(key)
      .map((v) => String(v).trim())
      .filter(Boolean);
    if (!values.length) {
      if (f.required) throw new RegistrationError("请填写" + f.name);
      continue;
    }
    result[f.code] =
      f.fieldType === "MULTI_ENUM" && f.options?.length ? values : values[0];
  }
  return result;
}
export function Register({
  next,
  username,
}: {
  next: string;
  username?: string;
}) {
  const [form, setForm] = useState<RegistrationForm>();
  const [loading, setLoading] = useState(true);
  const [retry, reload] = useState(0);
  const [error, setError] = useState("");
  const [busy, lock] = useState(false);
  const [result, finish] = useState<RegistrationResult>();
  const login = href("login") + (next ? "&next=" + enc(next) : "");
  useEffect(() => {
    if (username) return;
    let active = true;
    setLoading(true);
    setError("");
    async function fetchForm() {
      try {
        const schema = await request<RegistrationForm>(endpoint());
        if (
          !Array.isArray(schema?.fields) ||
          !["AUTO", "REVIEW"].includes(schema.approval)
        )
          throw new RegistrationError("无法读取注册设置，请稍后重试。");
        if (active) setForm(schema);
      } catch (e) {
        if (active)
          setError(
            e instanceof Failure && e.status === 404
              ? "本站暂未开放会员注册，请联系管理员。"
              : explain(e),
          );
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchForm();
    return () => {
      active = false;
    };
  }, [retry, username]);

  const pending = result?.status === "PENDING";
  if (username || result)
    return (
      <main className="center registration-result">
        <span className="tile">
          <Icon name={pending ? "clock" : "check"} />
        </span>
        <h1>{username ? "已登录" : pending ? "注册申请已提交" : "注册成功"}</h1>
        <p role="status">
          {username
            ? "当前账号为 " + username
            : pending
              ? "账号 " +
                result?.username +
                " 正在等待管理员审核。审核通过后，请使用注册时的账号和密码登录。"
              : "账号 " + result?.username + " 已通过审核，可以登录学习了。"}
        </p>
        <a className="primary" href={username ? href("home") : login}>
          {username ? "返回首页" : pending ? "返回登录" : "前往登录"}
          <Icon name="arrow" />
        </a>
      </main>
    );
  const review = form?.approval === "REVIEW";
  const visible =
    form?.fields.filter((f) => f.required || f.code === "email_s") ?? [];
  const extra = form?.fields.filter((f) => !visible.includes(f)) ?? [];
  return (
    <main className="registration">
      <aside>
        <img src="./assets/study.svg" alt="" />
        <h2>从这里开始学习</h2>
        <p>加入课程学习中心，随时继续学习，查看进度与证书。</p>
        {form && (
          <div className="approval">
            <Icon name={review ? "clock" : "shield"} />
            <div>
              <strong>{review ? "需要管理员审核" : "注册后自动通过"}</strong>
              <p>
                {review
                  ? "提交申请后，请等待审核通过再登录。"
                  : "账号创建成功后即可登录学习。"}
              </p>
            </div>
          </div>
        )}
      </aside>
      <section>
        <div className="register-heading">
          <h1>会员注册</h1>
          <p>
            已有账号？<a href={login}>去登录</a>
          </p>
        </div>
        {loading ? (
          <p role="status">正在读取注册信息…</p>
        ) : !form ? (
          <div>
            <p role="alert">{error}</p>
            <button onClick={() => reload((n) => n + 1)}>重新加载</button>
          </div>
        ) : (
          <form
            method="post"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setError("");
              const data = new FormData(e.currentTarget);
              const account = String(data.get("username")).trim(),
                password = String(data.get("password"));
              if (password !== data.get("confirm")) {
                setError("两次输入的密码不一致，请重新确认。");
                return;
              }
              lock(true);
              try {
                const fields = profile(data, form.fields);
                const registered = await request<RegistrationResult>(
                  endpoint(),
                  { username: account, password, fields },
                );
                if (
                  registered?.status !== "ACTIVE" &&
                  registered?.status !== "PENDING"
                )
                  throw new RegistrationError(
                    "暂时无法确认注册结果，请联系管理员。",
                  );
                // Only a server-confirmed active account may enter the login flow.
                if (
                  registered.status === "ACTIVE" &&
                  registered.autoLogin === true
                ) {
                  try {
                    await signIn(registered.username, password, next);
                    return;
                  } catch {
                    /* The account exists. Offer manual login without resubmitting registration. */
                  }
                }
                finish(registered);
              } catch (e) {
                setError(explain(e));
              } finally {
                lock(false);
              }
            }}
          >
            <label>
              会员账号{" "}
              <span className="required" aria-hidden="true">
                *
              </span>
              <input
                required
                name="username"
                autoComplete="username"
                maxLength={100}
                pattern={"[A-Za-z0-9._\\-]{3,100}"}
                title="3 至 100 位字母、数字、点、下划线或短横线"
                placeholder="请输入会员账号"
                aria-describedby="account-rule"
              />
              <small id="account-rule">
                3 至 100 位，可使用字母、数字、点、下划线和短横线。
              </small>
            </label>
            <div className="registration-pair">
              <label>
                设置密码{" "}
                <span className="required" aria-hidden="true">
                  *
                </span>
                <input
                  required
                  name="password"
                  type="password"
                  maxLength={100}
                  autoComplete="new-password"
                  placeholder="请输入密码"
                />
              </label>
              <label>
                确认密码{" "}
                <span className="required" aria-hidden="true">
                  *
                </span>
                <input
                  required
                  name="confirm"
                  type="password"
                  maxLength={100}
                  autoComplete="new-password"
                  placeholder="请再次输入密码"
                />
              </label>
            </div>
            <small className="password-tip">
              建议至少 8 位，包含大写字母、小写字母和数字。
            </small>
            <div className="registration-pair">
              {visible.map((f) => (
                <ProfileInput key={f.code} field={f} />
              ))}
            </div>
            {extra.length > 0 && (
              <details>
                <summary>更多资料（选填）</summary>
                <div className="registration-pair">
                  {extra.map((f) => (
                    <ProfileInput key={f.code} field={f} />
                  ))}
                </div>
              </details>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "正在提交…" : review ? "提交注册申请" : "立即注册"}
              <Icon name="arrow" />
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
