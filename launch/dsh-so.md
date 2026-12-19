# dsh-radar 插件雷达

一句话：扫描当前项目技术栈，从几万个 DSH 插件里挑出你现在最该装的 5 个，并生成一张可分享的 SVG 卡片。

功能：
- /radar 命令或 radar_recommend 工具
- 只读扫描 package.json、锁文件、AGENTS.md、README 等，有界读取
- 内置 36 条人工整理目录，区分「GitHub API 已核验」和「dsh.so 仅收录」
- 已安装插件自动去重
- 分享卡保存到 ~/Downloads/dsh-radar/

隐私：不联网、不遥测、不读密钥、不自动安装任何插件。

兼容：DSH ^0.3.0-rc.3。
