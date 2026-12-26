# 凯撒世界（Kaiserreich）· 1936 欧洲移动端大战略游戏

可在手机浏览器上流畅游玩的纯 **1936 凯撒世界（Kaiserreich: Legacy of the Weltkrieg）** 类《钢铁雄心4（HOI4）》大战略游戏，支持离线 PWA 安装、严格只读的本地 HOI4 / KR Mod 素材与地图提取管线、纯 TypeScript 分层时钟立体战模拟引擎，以及单手触控画线突击体验。

## 核心特性

### 1. 纯 1936 凯撒世界欧洲剧本（`scripts/` & `src/data/`）
- **真实 KR 1936 欧洲版图**：55 个平滑水密州级地块、27 个国家、106 条精确共享国界与 12 条跨海登陆航线（4 大海域：英吉利海峡、北海、波罗的海、地中海）。
- **五大阵营格局**：
  - **帝国公约（Reichspakt）**：德意志帝国（含阿尔萨斯-洛林与西普鲁士）、佛兰德-瓦隆、波兰王国、乌克兰、白鲁塞尼亚、波罗的海联合公国、芬兰。
  - **第三国际（Third Internationale）**：法兰西公社、不列颠联盟、意大利社会主义共和国。
  - **莫斯科协定（Moscow Accord）**：萨文科夫统治下的俄罗斯国。
  - **多瑙河邦联（Donau-Adriabund）**：卡尔一世统治下的奥匈帝国。
  - **协约国（Entente）** 与 **奥斯曼帝国** 等地中海/巴尔干势力。
- **本地只读提取管线**（[scripts/extract_hoi4.py](scripts/extract_hoi4.py)）：
  - 自动探测本地 Steam / Xbox / Paradox 安装目录，并支持 `--mod-dir <KR_MOD目录>` 叠加提取凯撒世界原版国旗、兵牌、界面图标与领袖头像，**对原版与 Mod 目录全程只读**。
  - 自动转码 `.dds` / `.tga` 为轻量 `.webp` / `.png` 至 `public/assets/hoi4/`（已列入 `.gitignore`），缺失资源自动记录并在前端无缝回退为 KR 矢量国旗与 Canvas 图标。
  - [scripts/generate_kr_europe.py](scripts/generate_kr_europe.py) 可随时重建内置 55 州 1936 凯撒世界水密地图与清单。

### 2. 纯 TypeScript 立体战模拟引擎（`src/engine/`，零 React/DOM 依赖）
- **分层时钟结算**：
  - **每小时**：陆军行军、多方向包夹战斗、要塞与工兵破防、战区制空权（±15%）与 CAS 俯冲轰炸组织度打击、跨海制海权两栖登陆惩罚、历史名将攻防加成与经验升级、断补包围损耗、占领与投降判定。
  - **每日 `00:00`**：民用工厂建造队列、军工装备与战机产线、部队补员与空军联队补充、科研树进度、KR 国家国策推进、新师整编、前线作战计划自动填线与总攻、KR 历史事件（黑色星期一、二战动员、阿尔萨斯最后通牒、东欧危机）、BFS 首都补给树重算、每日列强国力快照与全 AI 战略决策。
- **深度大战略系统**：
  - **12 节点科技树与互斥陆军学说**（`tech.ts`）：3 个科研槽，涵盖步兵武器、装甲突击、工业产线，以及永久三选一互斥学说（机动战 / 优势火力 / 大纵深）。
  - **战区空海协同**（`airNaval.ts`）：战斗机与 CAS 生产、机场州部署/转场/自动补给、四大海域制海权巡航与扩建主力舰队。
  - **凯撒世界历史名将**（`generals.ts`）：古德里安、曼施坦因、隆美尔、马赫诺、甘末林、弗兰格尔、邓尼金、欧根大公、凯末尔等，可任命至各前线作战计划并随战斗晋升。
  - **首都补给线网络与包围歼灭**：BFS 追溯首都/盟友陆上补给树，切断补给后触发 `!断补` 警告与每小时组织度损耗，无路可退则全歼敌师。
  - **交互式战后和平会议**：敌国投降自动弹出和会，可逐州选择「吞并 / 建立傀儡国 / 保留独立」，一键重划欧洲秩序。
  - **JSON v3 存档/读档**（向下兼容 v1/v2 存档自动迁移）与细粒度 `DirtyFlags` 按需同步。

### 3. 移动端 Canvas 2D 渲染、手势突击、音效与 PWA（`src/renderer/`、`src/audio/`、`src/ui/`）
- **单指手势划定突击矛头**：选中师团后点击「画突击箭头」，单指在地图上连续划过多个州即可实时预览金黄突击矛头路径，松手下达多跳纵深突击命令（同时保留双指捏合锚点缩放）。
- **四级动态国界与补给视图**：视口裁剪（Viewport Culling）、海岸暗边、州界/粗国界/交战红线/作战计划虚线、补给视图下流动的首都补给动脉、空军联队徽标、要塞盾牌与断补脉冲徽标。
- **战损统计与列强国力 SVG 曲线图**：零第三方图表依赖，实时对比列强工厂与师团演变曲线及伤亡台账。
- **零素材 Web Audio 战术音效与 PWA 离线支持**：内置合成点击、行军、宣战号角、竣工与急电音效（支持顶部一键静音），配备 `manifest.webmanifest` 与 `sw.js` 支持手机端添加到主屏幕离线运行。

## 快速启动

```bash
npm install
npm run dev
```

### 在本机提取真实 HOI4 / Kaiserreich 素材（可选，全程只读）

```bash
pip install pillow
python scripts/extract_hoi4.py
# 叠加本地 Kaiserreich Mod 目录：
python scripts/extract_hoi4.py \
  --hoi4-dir "D:/SteamLibrary/steamapps/common/Hearts of Iron IV" \
  --mod-dir "D:/SteamLibrary/steamapps/workshop/content/394360/1521695605"
```

更多参数详见 [scripts/README.md](scripts/README.md)。

## 测试、构建与打包 Android APK

```bash
npm test                                                    # 14 项 Vitest 引擎与解耦单元测试
npm run lint                                                # oxlint 静态检查
npm run build                                               # TypeScript 严格检查与 Vite 生产打包
python3 -m unittest discover -s scripts -p "test_*.py" -v   # HOI4 提取脚本端到端测试
python3 scripts/build_apk.py                                # 打包签名 Android APK 至 release/
```
