## 插件兼容性报告

插件：https://github.com/hdxz-nb/dsh-radar
DSH 版本：0.3.0-rc.3（Desktop 2.0.29-next）
安装方式：`dsh plugin add github:hdxz-nb/dsh-radar`（bundle，无构建脚本）
结果：通过

备注：
- `/radar` 命令与 `radar_recommend` 工具均可用；
- 本地测试覆盖技术栈识别、推荐数量、SVG 卡片生成、已安装插件去重；
- 无网络请求、无遥测、不读取密钥、不自动安装插件；
- 目录为人工整理，标注 GitHub API 核验与 dsh.so 收录两种来源。

仓库已提交 dsh.so 检查器，安全扫描无阻断级发现。

## 本机复验（Windows / DSH 0.3.0-rc.2）

- 环境：Node v24.22.3，Windows，本机运行时 DSH 0.3.0-rc.2（插件 engines.dsh 要求 ^0.3.0-rc.3，已按用户明确授权对该版本对授予豁免后加载）。
- 测试：`node test/probe.mjs` 覆盖技术栈识别、推荐数量、SVG 卡片、已安装插件去重、命令/工具注册、中文输出、compact 模式——全部通过。
- 修复：修正 `build()` 在 Windows 下无法识别 POSIX 风格绝对路径（URL.pathname 产生的 `/C:/...`）的缺陷；此前会静默回退到当前目录导致栈识别错误。修复后重新打包 `dsh-radar-0.1.0.tgz`（14,355 B），已核验包内含修复代码。

