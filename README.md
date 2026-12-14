# react-olc · 课程学习中心

PowerCMS 12 的 React 站点蓝图。对应主项目 docs/course-learning-center-requirements-specification.md 第 4 节、FR-LMS-092～094 和 14 页 UI 参考稿。项目提供七个内容模型、学员端 P-01～P-11、主题、公开页 SSR 入口及后台配置参考。P-12 由主平台管理端承载。

## 1.1.0 视觉更新

品牌图标、首页主视觉和课程预告均为本地 SVG。没有公开课程时提供登录、验证及学习指引，目录接口失败时显示可重试的错误提示。课程上架后按可见数据展示分类、推荐及最新课程。平台已有站点可只更新 react-olc-webapp.zip 中的静态文件。

构建后保持本机演示服务运行，使用与 smoke.cjs 相同的 Playwright 环境执行 node tests/layout.cjs，可验证四种视口、空站、断网、子路径及移动端章节折叠。截图写入系统临时目录的 olc-1.1.0 子目录。

## 运行

使用 Node 22.12+ 或 Node 20.19+，在 template 目录执行以下命令。

```sh
npm ci
npm run demo
```

打开 http://127.0.0.1:5187/ 。本机预览使用独立内存数据，可选课、切换章节、交卷、提交作业和验证 DEMO-01。仅供界面测试，不要输入真实账号或上传真实文件。重启后重置，不提供真实音视频、判分、证书或附件存储。

正式开发使用 npm run dev，默认代理到 localhost:8080。配置 VITE_SITE_ID 或由平台注入 window.__POWERCMS_SITE_ID__，站点键 VITE_SITE_KEY 默认 react-olc。可用 window.__POWERCMS_API_BASE__ 指定同源 API 根。生产模式不回退到演示数据。

## 构建与导入

```sh
npm run typecheck
npm test
npm run build
npm run package
```

dist 为静态客户端，ssr 为独立 Node 渲染模块。npm run package 生成仓库根目录 react-olc.zip，自动重新构建并包含 template/dist，按白名单打包，写入 SHA-256 摘要并回读校验。ZIP 不携带课程、题目实例、人员、学习数据、演示脚本或依赖。默认没有密钥时输出未签名包。平台 ENFORCE 策略要求可信签名。由受信任的构建环境提供 POWERCMS_PKG_SIGNING_KEY_DEV 和匹配的 OLC_KEY_ID（默认 dev-2026）后重新执行 npm run package，即可生成 HMAC-SHA256 签名包。密钥不得写入仓库或前端环境变量。请使用本项目打包命令，避免把本地文件一并归档。

浏览器回归脚本为 template/tests/smoke.cjs。在演示服务运行时，从已安装 playwright 和 Chromium 的环境执行 node tests/smoke.cjs，可选 CHROMIUM 指定浏览器路径。演示与测试脚本仅随源码分发。

## 使用范围

默认接入平台 Delivery、前台登录、视频断点与统计采集。选课、课程聚合、授权课件、考核、签发及验证需要学习业务域，详见 [初始化和接口约定](docs/integration.md)。站点包不创建业务表、后台角色或管理 API，也不包含答案判定和证书签名逻辑。上线须另行完成真实环境的权限、发布、性能和安全验收。

## 已导入站点返回 404

先确认导入报告的实际 siteKey 和 webappsPath。若站点存在、已启用 webapps 但缺少入口，可备份该站点原有静态目录，把 react-olc-webapp.zip 内的 index.html 和 assets/ 直接放在 powercms.webapps.root 下的实际站点键目录，保持服务进程可读。不要把恢复包导入 CMS，也不要覆盖站点模型。访问 /powernexus/webapps/{siteKey}/，检查 HTML、JS 和 CSS 均返回 200。恢复包仅含前端文件。完整包 react-olc.zip 支持 AUTO 和 NEVER 模式直接部署，ALWAYS 模式仍需服务器安装 Node 和 npm。
