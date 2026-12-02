# 高中理科公式与题型手册

数学、物理、化学三科的公式与题型整理，纯静态站点，无后端、无外部依赖。

## 内容

- 数学 12 个板块（57 节 / 228 题）
- 物理 6 章（24 节 / 96 题）
- 化学 5 章（16 节 / 64 题）

每条公式写清：成立条件、由来（推导起点）、用在（识别特征）、易错点。每节配一道例题与三道变式，按考场答卷格式分行书写。

## 结构

```
index.html          三科门户
math.html           数学目录          ch01–ch12.html   数学章节
physics.html        物理目录          ph01–ph06.html   物理章节
chemistry.html      化学目录          ce01–ce05.html   化学章节
search.html         全站搜索（211 条索引）
404.html            错误页
assets/style.css    样式（含移动端适配）
assets/math.js      迷你公式渲染器 + 页内搜索
assets/figs.js      图形动画驱动（点滑动、割线趋近、波形传播等）
assets/symbols.js   右下角「符号说明」挂件（记号表 + 图形约定）
assets/qa.js        右下角「问一问」站内检索问答（点开才载入索引）
assets/qa-index.js  问答索引：233 条，由页面内容自动生成，不联网
```

## 本地预览

双击 `index.html` 即可，无需服务器。若要用本地服务器：

```
python -m http.server 8000
```

然后访问 `http://localhost:8000`。

## 部署

### GitHub Pages

仓库 Settings → Pages → Source 选 `Deploy from a branch`，分支 `main`、目录 `/ (root)`，保存即可。
站点地址为 `https://<用户名>.github.io/<仓库名>/`。国内访问 `github.io` 不稳定。

## 内容说明

本站为个人整理的学习笔记，公式与例题经人工筛查，仍可能有疏漏；若与教材冲突，以教材为准，不作为权威资料使用。

章节按考点聚合，与教材目录不是一一对应，物理与化学目录页附有教材对照表。
