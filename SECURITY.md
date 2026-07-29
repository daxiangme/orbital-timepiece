# Security Policy

## Supported version

Security fixes target the current default branch and the latest deployed
version. Older snapshots and independently modified deployments are not
maintained by this project.

## Reporting a vulnerability

Please do not disclose a suspected vulnerability in a public issue. Use
GitHub's **Security → Report a vulnerability** flow for this repository. The
maintainer should enable private vulnerability reporting before the repository
is announced publicly.

If private vulnerability reporting is temporarily unavailable, contact the
repository owner through the private contact method listed on their
[GitHub profile](https://github.com/daxiangme). Include the affected revision, reproduction steps, expected impact,
and any suggested mitigation. Do not include real credentials or personal data.

Ordinary defects, visual regressions, and feature requests can use public
issues. Reports about third-party packages may also need to be sent to the
upstream maintainer.

## Deployment secrets

The browser bundle is public. Every `VITE_*` value is embedded at build time and
must be treated as non-secret. Private brand files should be staged only on the
build runner and referenced through `BRAND_ASSET_DIR`; do not commit them or put
binary files in GitHub Actions Variables.

---

# 安全策略

## 支持范围

安全修复仅面向当前默认分支和最新部署版本。旧快照及第三方自行修改的部署
不在维护范围内。

## 报告安全问题

请勿在公开 Issue 中披露疑似漏洞。优先使用仓库的 **Security → Report a
vulnerability** 私密报告入口；仓库正式公开前，维护者应启用 GitHub 私密
漏洞报告功能。

若该入口暂不可用，请通过仓库所有者的 [GitHub 资料页](https://github.com/daxiangme)
提供的私密联系方式沟通，
并附上受影响版本、复现步骤、可能影响和建议缓解方式。不要发送真实凭据或
个人数据。普通缺陷、视觉问题和功能建议可以使用公开 Issue。

浏览器产物是公开内容，所有 `VITE_*` 值都会在构建时写入，绝不能存放秘密。
私有品牌文件只应在构建机上暂存，并通过 `BRAND_ASSET_DIR` 引用；不要提交到
仓库，也不要把二进制文件放入 GitHub Actions Variables。
