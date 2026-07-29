# Orbital Timepiece

Orbital Timepiece is a single-screen, interactive personal clock built with
React, Vite, and Three.js. It renders live time in a configurable IANA time
zone, a pointer-reactive orbital field, collectible meteors, and accessible
fallbacks for touch, reduced-motion, forced-colors, and rendering failures.

The public repository is intentionally publish-safe: private branding is not
required, and ICP output is disabled unless a real filing number is supplied at
build time.

## Preview / 效果预览

![Orbital Timepiece desktop preview / 轨道时钟桌面端效果预览](docs/assets/orbital-timepiece-preview.png)

Live time, pointer-reactive gravity, collectible meteors, per-digit highlights,
and compact display controls share a single full-screen scene.

实时钟表、鼠标引力场、可吸收流星、数字流光与显示控制共同组成一屏式交互场景。

## English

### Interaction

- Move a fine pointer to bend nearby meteors toward the luminous cursor and
  absorb them.
- Left-click non-control space to capture all currently visible meteors.
- Right-click non-control space to release every stored point as an outward
  burst.
- Hover the clock to move the specular highlight across individual digits.
- Switch between 12-hour and 24-hour display and choose an accent palette.
- Follow the three-step desktop guide; each step advances only after its real
  interaction completes.

Touch, coarse-pointer, reduced-motion, forced-colors, and WebGL-failure paths
retain the system cursor and reduce or omit motion-heavy guidance.

### Requirements

- Node.js 24
- pnpm 11.9.0
- A modern browser with WebGL for the full visual effect

### Local development

```bash
pnpm install --frozen-lockfile
pnpm dev
```

The default development build needs no environment file, private image, API,
database, or secret. To test custom metadata, branding, or ICP output, copy
`.env.example` to `.env.local` and edit the local copy.

### Build and verification

```bash
pnpm test
pnpm run build
pnpm run test:sites
pnpm run preview
```

Run `build` before `test:sites`; the packaging tests verify files produced in
`dist`. The build emits:

- `dist/client/` — the static site for Nginx, Caddy, object storage, or a CDN.
- `dist/server/index.js` — the Sites-compatible Worker entry point.
- `dist/.openai/hosting.json` — Sites hosting metadata.

### Build-time configuration

All configuration is resolved while Vite builds the site. Changing environment
variables on a static server after `dist` has been generated does nothing;
rebuild and redeploy instead. Every `VITE_*` value is embedded in public browser
output and must never contain a secret.

| Variable | Built-in default | Purpose |
| --- | --- | --- |
| `VITE_SITE_TITLE` | `Orbital Timepiece` | Document, Open Graph, and application title. |
| `VITE_SITE_DESCRIPTION` | `An interactive orbital clock.` | Search and sharing description. |
| `VITE_SITE_URL` | empty | Canonical public origin, for example `https://clock.example`. |
| `VITE_SITE_LOCALE` | `en` | HTML and social-metadata locale. |
| `VITE_TIME_ZONE` | `Asia/Shanghai` | IANA time-zone identifier used by the live clock. |
| `VITE_LOCATION_LABEL` | `ASIA / SHANGHAI · UTC+08` | Visible location/time-zone label. |
| `VITE_BRAND_ENABLED` | `false` | Enables private favicon, app icons, and social image injection. |
| `VITE_BRAND_ASSET_BASE` | `/branding` | Public path where injected brand files are emitted. |
| `BRAND_ASSET_DIR` | empty | Build-machine-only directory containing the private brand files. It is not exposed to the browser. |
| `VITE_ICP_ENABLED` | `false` | Shows the ICP filing link when enabled. |
| `VITE_ICP_NUMBER` | empty | Exact issued ICP filing number. Required when ICP output is enabled. |
| `VITE_ICP_URL` | `https://beian.miit.gov.cn/` | ICP verification destination. |

Locale and time-zone values are validated during the build. Enabling ICP
without a number fails the build. Enabling branding without every required
private file also fails the build.

#### Why this is build-time configuration

Vite can substitute or bundle `VITE_*` values into application code and
`index.html`, but a static server has no application process that can read new
environment variables per request. A web manifest is also a static file, so the
build preparation step generates its final metadata and icon URLs before Vite
packages the site. Do not edit generated files in `dist` by hand.

### Private brand injection

Brand artwork and generated icons are deliberately excluded from Git. When
branding is enabled, `BRAND_ASSET_DIR` must point to a directory on the build
machine containing exactly these files:

```text
favicon-32x32.png
apple-touch-icon.png
icon-192.png
icon-512.png
og-image.png
```

A local setup can use an ignored directory:

```dotenv
VITE_BRAND_ENABLED="true"
VITE_BRAND_ASSET_BASE="/branding"
BRAND_ASSET_DIR=".private/branding"
```

The build copies these files into the generated site and creates the matching
favicon, Apple touch icon, web-manifest, Open Graph, and Twitter metadata. The
source images remain outside the repository. Do not put binary artwork in a
`VITE_*` value.

### ICP configuration

ICP output is hidden by default. Enable it only after an exact filing number has
been issued:

```dotenv
VITE_ICP_ENABLED="true"
VITE_ICP_NUMBER="<exact-issued-filing-number>"
VITE_ICP_URL="https://beian.miit.gov.cn/"
```

The filing number is public information, not a secret. Keep it disabled in
generic CI and preview builds so the open-source artifact never invents or
inherits a maintainer-specific filing number.

### GitHub Actions Variables

For a deployment workflow, store non-sensitive text configuration under
**Settings → Secrets and variables → Actions → Variables**:

- `VITE_SITE_TITLE`, `VITE_SITE_DESCRIPTION`, `VITE_SITE_URL`,
  `VITE_SITE_LOCALE`, `VITE_TIME_ZONE`, and `VITE_LOCATION_LABEL`
- `VITE_BRAND_ENABLED` and `VITE_BRAND_ASSET_BASE`
- `VITE_ICP_ENABLED`, `VITE_ICP_NUMBER`, and `VITE_ICP_URL`

GitHub Actions Variables cannot carry the private image files. A deployment job
should download them from a private repository or private object storage using
an Actions secret, place them in a temporary runner directory, and set
`BRAND_ASSET_DIR` to that directory. Do not print its contents or upload it as a
public artifact.

The committed CI workflow deliberately forces branding and ICP output off. It
therefore verifies that forks and pull requests can build without access to any
maintainer-owned configuration. A separate deployment workflow may opt in after
staging the required values and files.

### Deploying to a static server

Build with the final production environment, then upload only the contents of
`dist/client` to the web root. The current asset paths expect deployment at the
domain root, such as `https://clock.example/`, rather than a nested subpath.

A minimal Nginx routing shape is:

```nginx
root /var/www/orbital-timepiece/dist/client;
index index.html;

location /assets/ {
    try_files $uri =404;
    expires 1y;
    add_header Cache-Control "public, immutable";
}

# Injected brand filenames are not content-hashed.
location /branding/ {
    try_files $uri =404;
    expires 1d;
}

location / {
    try_files $uri $uri/ /index.html;
}

location = /index.html {
    add_header Cache-Control "no-cache";
}
```

Terminate TLS, redirect HTTP to HTTPS, and enable compression in the surrounding
server configuration. `pnpm run preview` is a local verification server, not the
production process.

### Deploying to Sites

Set the build-time environment, then run:

```bash
pnpm run build
pnpm run test:sites
```

Hand off the complete `dist` directory to the Sites-compatible hosting flow.
The Worker entry expects the platform-provided `ASSETS` binding; it is not a
standalone Node.js HTTP server and should not be launched with
`node dist/server/index.js`.

### Repository layout

```text
src/                         React application and interactions
worker/index.js              Sites asset worker and SPA fallback
scripts/prepare-sites-build.mjs
                             Production/Sites artifact preparation
tests/                       Configuration and Sites packaging tests
public/                      Non-private static inputs
.openai/hosting.json         Sites hosting metadata
```

### License scope

Project-owned source code and documentation are licensed under the
[MIT License](LICENSE), copyright © 2026 daxiangme.

That license does **not** grant rights to:

- private logos, brand marks, icons, or social artwork supplied through
  `BRAND_ASSET_DIR`;
- third-party code, fonts, or icons, which retain their original licenses; or
- visual references and QA artifacts unless they carry an explicit license.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for third-party attribution.

---

## 中文

### 项目简介

Orbital Timepiece 是一个使用 React、Vite 与 Three.js 构建的单屏交互个人时钟。
它展示可配置 IANA 时区的实时日期与时间，并提供鼠标响应的引力场、可吸收流星、
12/24 小时切换和配色控制。触屏、减少动态效果、强制颜色及 WebGL 异常场景均有
无障碍回退。

公开仓库默认不依赖私有 Logo，也默认不显示 ICP 信息，因此 Fork 和 Pull Request
无需维护者的私有文件即可构建。

### 交互方式

- 移动精细指针，使附近流星弯向发光鼠标并被吸收。
- 在非控件区域单击左键，一次性吸收当前可见流星。
- 在非控件区域单击右键，将已储存光点全部向外释放。
- 鼠标经过时间数字时，流光只高亮对应数字。
- 可切换 12/24 小时制和强调色。
- 桌面端三步引导只会在对应真实操作完成后推进。

### 本地开发

需要 Node.js 24、pnpm 11.9.0，以及支持 WebGL 的现代浏览器。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

默认开发无需环境文件、私有图片、API、数据库或秘密。需要测试自定义站点信息、
品牌或 ICP 时，将 `.env.example` 复制为 `.env.local` 后修改本地副本。

构建与验证：

```bash
pnpm test
pnpm run build
pnpm run test:sites
pnpm run preview
```

必须先构建再运行 Sites 测试。普通静态服务器只部署 `dist/client`；Sites 托管
使用完整 `dist`，其中还包含 Worker 入口和托管元数据。

### 构建期配置

所有配置都在 Vite 构建时解析。生成 `dist` 后再修改服务器环境变量不会改变静态
页面，必须重新构建并部署。所有 `VITE_*` 都会进入公开浏览器产物，禁止存放秘密。

| 变量 | 内置默认值 | 用途 |
| --- | --- | --- |
| `VITE_SITE_TITLE` | `Orbital Timepiece` | 页面、分享卡片和应用标题。 |
| `VITE_SITE_DESCRIPTION` | `An interactive orbital clock.` | 搜索和分享描述。 |
| `VITE_SITE_URL` | 空 | 正式站点 Origin，例如 `https://clock.example`。 |
| `VITE_SITE_LOCALE` | `en` | HTML 与社交分享元数据语言。 |
| `VITE_TIME_ZONE` | `Asia/Shanghai` | 实时时钟使用的 IANA 时区。 |
| `VITE_LOCATION_LABEL` | `ASIA / SHANGHAI · UTC+08` | 页面可见的位置／时区标签。 |
| `VITE_BRAND_ENABLED` | `false` | 是否注入私有 favicon、应用图标和分享图。 |
| `VITE_BRAND_ASSET_BASE` | `/branding` | 注入品牌文件的公开路径。 |
| `BRAND_ASSET_DIR` | 空 | 构建机上的私有品牌目录，不会暴露给浏览器。 |
| `VITE_ICP_ENABLED` | `false` | 是否显示 ICP 备案链接。 |
| `VITE_ICP_NUMBER` | 空 | 已签发的完整备案号；启用 ICP 时必填。 |
| `VITE_ICP_URL` | `https://beian.miit.gov.cn/` | 备案查询链接。 |

构建时会校验语言和时区。启用 ICP 却没有备案号会失败；启用品牌却缺少任何一个
规定文件也会失败。

`index.html` 可以由 Vite 注入构建期值，但静态服务器无法按请求读取新环境变量；
Web Manifest 同样是静态文件，因此准备脚本会在打包前生成最终 manifest 和图标
路径。不要手工修改 `dist`。

### 私有品牌注入

Logo 与生成图标不会提交到 Git。启用品牌时，`BRAND_ASSET_DIR` 指向的构建机
目录必须包含以下固定文件：

```text
favicon-32x32.png
apple-touch-icon.png
icon-192.png
icon-512.png
og-image.png
```

本地可以使用已被忽略的目录：

```dotenv
VITE_BRAND_ENABLED="true"
VITE_BRAND_ASSET_BASE="/branding"
BRAND_ASSET_DIR=".private/branding"
```

构建会复制这些文件，并生成匹配的 favicon、Apple Touch Icon、Web Manifest、
Open Graph 和 Twitter 元数据；源文件始终留在仓库之外。

### ICP 配置

ICP 默认隐藏。只有取得真实完整备案号后才能启用：

```dotenv
VITE_ICP_ENABLED="true"
VITE_ICP_NUMBER="<已签发的完整备案号>"
VITE_ICP_URL="https://beian.miit.gov.cn/"
```

备案号是公开信息，可以放在 GitHub Actions Variables，但公共 CI 和通用预览应
保持关闭，避免开源产物带入维护者专属备案信息。

### GitHub Actions Variables

部署工作流可以在 **Settings → Secrets and variables → Actions → Variables**
配置所有非敏感 `VITE_*` 文本。`VITE_SITE_URL` 等环境相关值应按部署环境设置。

Actions Variables 不能承载私有图片。部署任务应使用 Actions Secret 从私有仓库
或私有对象存储下载图片到 Runner 临时目录，再把 `BRAND_ASSET_DIR` 指向该目录；
不要输出文件内容，也不要把它们上传为公开 Artifact。

仓库自带 CI 会强制关闭品牌和 ICP，确保外部 Fork 和 Pull Request 不需要任何
维护者私有配置。正式部署工作流在准备好文本变量和品牌文件后再显式开启。

### 部署

普通服务器应在正式环境变量下构建，然后只把 `dist/client` 内容上传到站点根目录。
当前资源路径面向域名根路径部署。Nginx/Caddy 需要配置 HTTPS、压缩、SPA 回退、
`index.html` 不长期缓存、哈希资源长期缓存；私有品牌文件名没有哈希，不应设置
永久不可变缓存。`pnpm run preview` 只用于本地验收。

Sites 部署需要运行：

```bash
pnpm run build
pnpm run test:sites
```

随后将完整 `dist` 交给兼容 Sites 的托管流程。`dist/server/index.js` 依赖平台提供
的 `ASSETS` 绑定，不是独立 Node HTTP 服务，不能直接用 Node 启动。

### 许可证范围

项目原创源码与文档采用 [MIT License](LICENSE)，版权所有 © 2026 daxiangme。

MIT License 不覆盖通过 `BRAND_ASSET_DIR` 注入的私有 Logo、品牌图、图标或分享图；
第三方代码、字体和图标仍适用各自许可证；视觉参考和 QA 产物除非单独声明，也不在
本项目 MIT 授权范围内。第三方归属见
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
