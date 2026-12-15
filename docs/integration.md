# 初始化和接口约定

## 导入检查

1. 在管理端预检 ZIP。blocked 须修复，confirmable 选择重命名或二次确认覆盖，WARN 由管理员复核。不得覆盖 system.*。检查导入站点及 React 模板绑定，构建入口 npm run build，输出 dist。
2. 核对 olc_course、olc_instructor、olc_chapter、olc_question、olc_quiz、olc_assignment、olc_rule。将 search/course.yaml 的 olc_subject 分类根和子节点映射到 CATEGORY，技能使用 TAG。讲师、章节、测验和作业使用可排序重复组内的内容引用。规则维护版本、进度阈值、考核要求和签发开关。打包检查只验证源文件，导入后需在目标站点核对实际绑定。
3. workflows/course.yaml 和 search/course.yaml 为管理端配置参考。导入器不会自动建立工作流、分类实例或索引。编辑送审、审核员复核、发布员按 Release 发布。检查所有引用已批准，视频 READY，试学范围、证书模板、截止时间及移动章节的进度处理策略已确认。后台批改、撤销重签、统计与审计在主平台或学习业务域配置。
4. 题库、解析、测验配置和私有课件设为禁止公开交付，不允许前台直接查询。访客索引只收录已上线公开课程。前台使用 FRONTEND 会话，登录态和预览使用 private, no-store 与 Vary: Cookie。网关须按站点、会员档和对象权限保护所有资源，未授权走 404 或引导登录与 403，不得将后台登录态作为会员。真实上线前检查跨会员、跨站、匿名和已登录四种情况。
5. 目录默认调用 GET /api/v1/delivery/sites/{siteId}/contents/query，限定 PUBLISHED、forViewer=true，按课程、讲师和章节分别查询。现有接口每类最多 50 条且返回完整可见字段，仅适合小型公开目录。受限课件或大目录应设置 VITE_CATALOG=learning，由学习服务仅返回授权目录投影，封面映射为可用 URL、分类映射为斜杠分隔的层级名称。当前客户端在返回集合内组合筛选和每页显示 20 条，服务端全文检索与游标分页需额外适配。

## 前台接口

站点根为 /api/v1。平台登录使用 /auth/me、/auth/frontend/login 和 /auth/frontend/logout。视频读取 /frontend/me/progress?contentId=章节ID，向 /delivery/analytics/collect 上报 VIDEO_PLAY、VIDEO_HEARTBEAT、VIDEO_END。统计接入需启用站点及允许来源。播放期间失败事件在当前页面内重试，离页后未成功的事件不保证补送。

以下路径是本项目约定的学习服务接口，前缀 /frontend/sites/{siteId}/learning。类型定义见 template/src/api.ts 和 learning.tsx。写接口传 Idempotency-Key，服务端从会话确定身份，验证 CSRF、授权和幂等性，按事务写入业务数据和 Outbox。不得信任浏览器传入的分数、完成度或身份。

| 请求 | 约定 |
| --- | --- |
| GET /catalog | 当前访问者可见的 Course[]，含有序章节元数据、教师、条件和评价。禁止返回课件正文或答案 |
| GET /me | Space，含本人课程进度、待办、成绩、累计时长、证书和限时下载链接 |
| POST /courses/{c}/enroll、/courses/{c}/favorite | 选课传空对象，收藏传 active 布尔值 |
| GET /courses/{c}/chapters/{id} | Lesson，返回授权的签名媒体 URL、清晰度、字幕、文字稿、正文或经清洗的 HTML、完成方式和停留秒数 |
| POST /courses/{c}/chapters/{id}/complete | 服务端校验完成条件，聚合课程进度并评估结业 |
| POST /courses/{c}/quizzes/{id}/attempts | 开始或恢复作答，返回 id、serverTime、deadline 及不含答案的 questions |
| POST /courses/{c}/quizzes/{id}/attempts/{attempt}/submit | answers 为题目 ID 到字符串数组的映射。服务端按快照判分、到期收卷，返回 status 和可选 score |
| GET /courses/{c}/assignments/{id} | Task，含截止时间、允许扩展名数组（含点）、大小、提交许可及批改记录 |
| POST /courses/{c}/assignments/{id}/submissions | multipart 的 text 和可选 file，服务端复核、扫描、签名存储及安排批改 |
| POST /verify | 请求 number。仅 VALID 返回 maskedName、course、issuer、date。撤销与不存在统一对外显示不可验证。须服务端限流、审计和验签 |

## 会员注册与审核

从页头「注册」或登录页「立即注册」进入 ?p=login&mode=register。该页面复用原有免索引登录路由，不需要修改服务器路由。前台以当前站点 ID 调用 GET 和 POST /api/v1/delivery/sites/{siteId}/member-registration，字段来自已发布的会员资料模型。可选资料折叠显示。

后台「系统配置」中的「会员注册需审核」决定新注册账号的状态。启用后，注册提交返回 PENDING，管理员在本站会员管理中通过审核后，学员才可登录。关闭时，服务端返回 ACTIVE 且 autoLogin 为 true 才自动登录，失败时可再次手动登录。注册页不修改站点策略，不在浏览器存储密码。正式使用时请在 HTTPS 下提供账号和密码表单。

## 证书核验与测验恢复

PowerCMS 需同时升级包含 V169 的后端。匿名例外仅适用于上述 POST /verify，其他学习操作仍受原权限控制。按站点和客户端地址在单个实例内每分钟默认允许 30 次，可通过 powercms.learning.verify-per-minute 调整。多实例部署需在可信网关统一限流。

核验查询 learning_certificate_verification。受信任的签发服务应先验签，再同步站点 ID、去除首尾空白的编号的 UTF-8 SHA-256 小写十六进制摘要、脱敏姓名、课程、机构、签发与到期时间。撤销时同步 revoked_at。已签发记录需由签发方回填，尚未同步、过期和撤销的编号均返回 INVALID。本包没有签发服务或生产证书数据。

作答暂存于当前标签页 sessionStorage，按站点、账号、课程和测验隔离。刷新时用原 Idempotency-Key 请求恢复，学习服务应重验权限并返回原答卷 ID、原截止时间、当前服务器时间、题目及可选的本人 answers。只有答卷一致才合并本地作答。交卷成功或退出登录时清理草稿。禁用浏览器存储时页面会提示。跨设备续答需要学习服务提供已保存的答案。

## 公开页面

原生部署时，升级后的 PowerCMS 识别 react-olc 站点键或发布目录下的 olc-site.txt，在 /webapps/{siteKey}/ 下按请求输出公开 HTML、robots.txt、sitemap.xml 并对缺失页面返回 404。目录与默认客户端使用同一发布及 ACL 过滤规则，每种模型最多 50 条。站点使用子路径时，须在域名根的 robots.txt 中引用站点地图绝对地址，网关应传递正确的外部主机名和协议。仅替换前端 ZIP 无法升级服务器的权限、SEO 和 HTTP 状态处理。

### 独立 Node SSR

构建后设置 PUBLIC_URL 为以斜杠结尾的站点地址，PUBLIC_FEED 为可信的匿名目录 JSON 地址，执行 npm run serve。默认监听 127.0.0.1:4174，网关转发站点、robots.txt、sitemap.xml，API 与媒体路径仍交给平台。目录采用 Course[]，仅 public 严格为 true 的条目可进入 SSR 与站点地图。发布和下架时同步更新目录。静态 dist 默认 noindex。会员专属路由、预览及登录后的受限课程需由网关按授权交付动态客户端，避免被匿名 SSR 误判为 404。部署时保证客户端目录和 SSR 来源一致。

本包未提供学习服务、生产鉴权策略、签发密钥、数据留存策略或压测报告。上线前依规格书第 13 节执行实际导入与回滚、权限隔离、断点、考核、证书、性能、安全、无障碍和 UAT 验收。
