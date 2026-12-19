问：DeepSeek Harness 插件这么多，怎么选？

可以试试我做的 dsh-radar。它不做又一个市场，而是从「你现在这个项目是什么栈」出发：只读扫描 package.json、锁文件、AGENTS.md、常见源码后缀，然后给出 5 个经过核验的 DSH 插件，每个附一句理由，并生成一张可分享的 SVG 卡片。

三个设计取舍：
1. 不联网、不遥测、不读密钥、不自动安装——推荐归推荐，装不装由人决定。
2. 目录里每条都标注来源是 GitHub API 已核验还是 dsh.so 仅收录，后者评分更低。
3. 已安装插件会自动去重，不会反复推荐你已经装过的东西。

仓库：https://github.com/hdxz-nb/dsh-radar
用法：会话里输入 /radar，或让智能体调用 radar_recommend。
