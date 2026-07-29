# Contributing to Orbital Timepiece

Thank you for helping improve Orbital Timepiece. Small, focused changes with a
clear reason and reproducible verification are easiest to review.

## Development setup

Use Node.js 24 and pnpm 11.9.0.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Copy `.env.example` to `.env.local` only when you need to exercise build-time
configuration. The public development path must continue to work with branding
and ICP output disabled.

## Before opening a pull request

Run the same checks as CI:

```bash
pnpm test
pnpm run build
pnpm run test:sites
pnpm audit --audit-level high
```

For visual changes, test both desktop and mobile layouts, keyboard focus,
reduced motion, coarse pointers, and the system-cursor fallback. Include a short
description of the behavior before and after the change.

## Repository hygiene

- Do not commit `.env` files, credentials, private brand artwork, generated
  icons, `node_modules`, `dist`, temporary files, or local QA captures.
- Private branding belongs outside the repository and is supplied at build time
  through `BRAND_ASSET_DIR`.
- If you add or rename configuration, update both `.env.example` and `README.md`.
- Do not invent an ICP filing number. The public default remains disabled.
- Keep third-party copyright and license notices intact. Do not copy code or
  assets unless their redistribution terms are compatible and documented.

## Change scope

Prefer one concern per pull request. Explain user-visible tradeoffs, identify
new dependencies, and call out any change to the generated `dist` contract.
Contributions to project-owned code and documentation are submitted under the
MIT License. Third-party and privately supplied materials retain their own
terms.

---

# 为 Orbital Timepiece 贡献

感谢参与。请尽量保持改动聚焦、动机清楚，并提供可复现的验证结果。

## 开发准备

使用 Node.js 24 与 pnpm 11.9.0：

```bash
pnpm install --frozen-lockfile
pnpm dev
```

只有需要测试构建期配置时，才将 `.env.example` 复制为 `.env.local`。不开启
品牌和 ICP 的公共默认构建必须始终可用。

## 提交前检查

```bash
pnpm test
pnpm run build
pnpm run test:sites
pnpm audit --audit-level high
```

视觉改动请同时检查桌面端、移动端、键盘焦点、减少动态效果、粗指针设备，
以及系统鼠标回退，并简要说明改动前后的行为。

## 仓库规范

- 不要提交 `.env`、凭据、私有品牌图、生成图标、`node_modules`、`dist`、
  临时文件或本地 QA 截图。
- 私有品牌素材必须放在仓库外，并通过 `BRAND_ASSET_DIR` 在构建时注入。
- 新增或重命名配置时，同时更新 `.env.example` 与 `README.md`。
- 不得虚构 ICP 备案号；公共默认状态必须保持关闭。
- 保留第三方版权和许可声明，只引入许可兼容且已记录来源的代码与素材。

请让每个 Pull Request 只解决一个主要问题，说明用户可见的权衡、新依赖，
以及是否改变 `dist` 产物约定。原创代码和文档按 MIT License 提交；第三方
和私有素材仍适用各自条款。
