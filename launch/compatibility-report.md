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
