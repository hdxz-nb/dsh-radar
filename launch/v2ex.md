标题：做了一个 DSH 插件雷达：按你的项目技术栈推荐 5 个插件

正文：
DSH 的插件太多了，dsh.so 收录几万个，awesome 列表几万星，但真到用的时候还是不知道该装哪个。

我做了个小插件 dsh-radar：在会话里输入 /radar，它扫描当前项目的 package.json、锁文件、AGENTS.md、常见源码后缀，然后推荐 5 个经过核验的 DSH 插件，每个都附一句理由，还会生成一张 SVG 卡片。

几个刻意的设计：
- 不联网、不遥测、不读密钥、不自动安装；
- 推荐目录是人工整理的，来源和 stars 都标注，GitHub API 核验过的和 dsh.so 仅收录的分开展示；
- 已装插件会自动去重；
- 纯本地、确定性打分，不调模型。

仓库： https://github.com/hdxz-nb/dsh-radar
安装： dsh plugin add github:hdxz-nb/dsh-radar

欢迎提 PR 补充你认可的插件，也欢迎晒出你的雷达卡片。
