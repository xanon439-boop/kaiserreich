# 凯撒帝国 / 钢铁雄心 · 1936 欧洲移动端大战略游戏

可在手机浏览器上流畅游玩的类《钢铁雄心4（HOI4）》大战略游戏框架，包含严格只读的本地 HOI4 素材转码与州级平滑地图提取管线、纯 TypeScript 分层时钟模拟引擎、HTML5 Canvas 2D 三级国界与视口裁剪渲染器，以及移动端单手触控战情界面。

## 核心架构与特性

### 1. 本地只读 HOI4 提取与平滑几何管线（`scripts/`）
- [extract_hoi4.py](scripts/extract_hoi4.py)：
  - 自动探测本机 Steam 注册表、`libraryfolders.vdf`、`XboxGames`、`Paradox` 以及 Linux/macOS/WSL 路径（支持 `--hoi4-dir`），**对原版目录全程只读**。
  - 按需将 `.dds` / `.tga`（核心国家默认意识形态国旗、兵牌、顶栏/战斗/国策图标与 1936 领袖头像）转码为轻量化 `.webp` / `.png` 至 `public/assets/hoi4/`（已列入 `.gitignore`），输出 `src/data/asset_manifest.json`；缺失 DLC 路径自动跳过记录，前端无缝矢量回退。
  - 解析 `map/provinces.bmp`、`map/definition.csv`、`history/states/*.txt`、`common/countries/colors.txt`（兼容 RGB/HSV）、`localisation/` 中文/英文州名与地堡要塞等级，将同州省份合并为州级多边形，通过**三重点固定共享边平滑算法 + Douglas-Peucker 抽稀**生成 100% 水密的 `src/data/map_europe_1936.json` 与精确共享边界段 `borders`。
- [generate_fallback_europe.py](scripts/generate_fallback_europe.py)：生成仓库内置的 55 州 / 24 国 1936 欧洲平滑水密回退地图（含马奇诺防线、苏台德要塞与 1936 三大阵营）。

### 2. 纯 TypeScript 模拟引擎（`src/engine/`，零 React/DOM 依赖）
- **分层时钟结算**：
  - **每小时**：部队行军、多方向包夹陆战、陆地要塞与工兵破防、支援连属性加成、组织度恢复、战壕构筑、占领/投降判定与陆军经验获取。
  - **每日 `00:00`**：民用工厂建造队列（民厂/军厂/基建/陆地要塞）、军工装备产出与部队补员、国策树推进与奖励、新师整编部署、前线作战计划自动填线与总攻、历史/战时事件触发、以及全 AI 战略与战术决策。
- **核心战略系统**：
  - **一键前线作战计划**（`battlePlan.ts`）：自动将部队均匀填补至敌方边境并在总攻模式下协同突击，手动微操始终保持最高优先级。
  - **征兵与经济法案**：消耗政治点数颁布 `志愿兵制 → 全民动员`、`民用经济 → 总动员`。
  - **陆军经验与编制支援连**：战斗积累陆军经验，为步兵/装甲/摩步/山地编制加装支援炮兵连、工兵连、侦察连、反坦克炮连。
  - **三大阵营与同盟协防**：同盟国（英法）、轴心国（德）、共产国际（苏），宣战自动触发同盟协防，外交面板支持邀请入盟。
  - **JSON 存档/读档**（v2 Schema，向下兼容 v1 存档）与位掩码 `DirtyFlags` 按需同步。

### 3. Canvas 2D 渲染器与移动端军工 UI（`src/renderer/` & `src/ui/`）
- `Path2D` 缓存 + AABB 视口裁剪（Viewport Culling）、海岸暗边、**四级动态共享边界**（州界 / 粗国界 / 脉动交战红线 / 作战计划虚线）、占领斜纹、多向包夹进攻箭头、要塞徽章（`F1`–`F5`）、兵牌、战斗气泡与平滑镜头插值。
- 统一 Pointer Events 触控：单指平移、双指捏合锚点缩放、点击兵牌自动进入高亮目标选择、支持底部抽屉内点击师团标签分兵微操。

## 快速启动

```bash
npm install
npm run dev
```

### 在本机提取真实 HOI4 素材与地图（可选）

```bash
pip install pillow
python scripts/extract_hoi4.py
# 手动指定目录：
python scripts/extract_hoi4.py --hoi4-dir "D:/SteamLibrary/steamapps/common/Hearts of Iron IV"
```

更多参数详见 [scripts/README.md](scripts/README.md)。

## 测试与构建

```bash
npm test                                                    # 13 项 Vitest 引擎与解耦单元测试
npm run lint                                                # oxlint 静态检查
npm run build                                               # TypeScript 严格检查与 Vite 生产打包
python3 -m unittest discover -s scripts -p "test_*.py" -v   # HOI4 提取脚本端到端测试
```
