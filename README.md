# 凯撒帝国 / 钢铁雄心 · 1936 欧洲移动端大战略 MVP

可在手机浏览器上流畅游玩的类《钢铁雄心4（HOI4）》大战略游戏框架，内置严格的只读本地 HOI4 素材转码与州级地图提取管线、纯 TypeScript 分层时钟模拟引擎、HTML5 Canvas 2D 视口裁剪渲染器，以及移动端触控交互界面。

## 核心架构

- `scripts/extract_hoi4.py`：本地 HOI4 安装目录**严格只读**按需提取脚本：
  - 自动探测 Steam / `libraryfolders.vdf` / XboxGames / Paradox 常见路径（支持 `--hoi4-dir` 显式指定）。
  - 将 `.dds` / `.tga`（国旗、兵牌、顶栏/国策图标、1936 领袖头像）按需转码为轻量化 `.webp` / `.png` 输出至 `public/assets/hoi4/`（已 `.gitignore`），生成 `src/data/asset_manifest.json`；缺失 DLC 路径自动跳过记录，前端无缝回退为 Canvas 2D 矢量绘制。
  - 解析 `map/provinces.bmp`、`map/definition.csv`、`history/states/`、`common/countries/colors.txt` 与 `history/units/*_1936.txt`，截取 1936 欧洲主要战区并将同州省份合并为州级多边形，经 Douglas-Peucker 抽稀后输出 `src/data/map_europe_1936.json`。
- `src/engine/`：**纯 TypeScript 模拟引擎**（零 React / DOM / Zustand 依赖）：
  - 分层时钟：每小时结算行军、陆战、组织度恢复与占领；每日 `00:00` 结算工厂产出、装备补员、国策进度、新师整编与 AI 战略决策。
  - 支持完整确定性 JSON 存档 / 读档（`exportSaveJson` / `importSaveJson`）。
  - 通过位掩码 `DirtyFlags` 按需通知 UI，杜绝 60fps 无效 React 重渲染。
- `src/renderer/`：HTML5 Canvas 2D 渲染器与统一触控控制器：
  - `Path2D` 几何缓存 + AABB 视口裁剪（Viewport Culling）。
  - 单指平移、双指捏合锚点缩放、政治/地形/补给三视图、占领斜纹、动态行军/进攻箭头、兵牌与战斗气泡。
- `src/store/gameStore.ts`：Zustand 薄桥接层，按引擎脏标记分段同步 UI。
- `src/ui/`：移动端优先的深色军工战情 HUD 与底部抽屉（选国大厅、州详情、师团指令、战役进度、国策树、生产征兵、外交宣战、JSON 存读档）。

## 快速启动

```bash
npm install
npm run dev
```

### 在本机提取真实 HOI4 本地素材与地图（可选）

> 仓库内置了 55 州 / 24 国 1936 欧洲矢量回退数据集，无需本地 HOI4 也可立即运行。若本机已安装《钢铁雄心4》，执行下方命令即可自动转码替换：

```bash
pip install pillow
python scripts/extract_hoi4.py
# 如需手动指定路径：
python scripts/extract_hoi4.py --hoi4-dir "D:/SteamLibrary/steamapps/common/Hearts of Iron IV"
```

更多参数详见 [scripts/README.md](scripts/README.md)。

## 测试与构建

```bash
npm test                                                    # 引擎与架构解耦 Vitest 单元测试
npm run lint                                                # oxlint 静态检查
npm run build                                               # TypeScript 严格检查与 Vite 生产打包
python3 -m unittest discover -s scripts -p "test_*.py" -v   # HOI4 提取脚本端到端测试（含只读防篡改校验）
```
