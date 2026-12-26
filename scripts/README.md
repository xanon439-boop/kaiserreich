# HOI4 本地素材与地图提取管线（严格只读）

本目录包含面向《钢铁雄心4（Hearts of Iron IV）》本地游戏目录的只读素材转码与州级地图提取脚本。

> **隐私与版权说明**：提取出的图像资产输出到 `public/assets/hoi4/`，该目录已列入 `.gitignore`，不会误提交到 Git 仓库。未提取本地素材时，前端会自动使用内置的 1936 欧洲州级地图与 Canvas 2D 矢量回退渲染，零报错启动。

## 一、环境准备

需要 Python 3.9+ 与 Pillow（用于解码 `.dds` / `.tga` / `.bmp` 并转码为 `.webp` / `.png`）：

```bash
pip install pillow
```

## 二、一键自动查找并提取

脚本会自动扫描 Steam 注册表、`libraryfolders.vdf`、常见 SteamLibrary / XboxGames / Paradox 路径（支持 Windows / WSL / macOS / Linux），**对原版目录全程只读**：

```bash
# Windows
python scripts/extract_hoi4.py

# Linux / macOS
python3 scripts/extract_hoi4.py
```

### 手动指定游戏目录或参数

```bash
python scripts/extract_hoi4.py \
  --hoi4-dir "D:/SteamLibrary/steamapps/common/Hearts of Iron IV" \
  --format webp \
  --epsilon 1.6
```

常用参数：
- `--hoi4-dir <路径>`：显式指定 HOI4 游戏根目录（也支持环境变量 `HOI4_DIR`）。
- `--format webp|png`：转码输出格式，默认 `webp`（体积最小，适合手机端加载）。
- `--bbox x0,y0,x1,y1`：自定义截取 `map/provinces.bmp` 的战区像素范围（默认截取 1936 欧洲主要战区）。
- `--stride <整数>`：像素降采样步长（原版 5632×2048 地图默认 `2`，兼顾精度与提取速度）。
- `--epsilon <浮点>`：Douglas-Peucker 州级多边形路径抽稀容差（默认 `1.6`）。
- `--skip-map`：仅提取国旗/图标/头像素材，不覆盖现有 `src/data/map_europe_1936.json`。

## 三、产出文件

1. `public/assets/hoi4/`（已 `.gitignore`）：
   - `flags/*.webp`：核心剧本国家默认意识形态国旗（由 `gfx/flags/medium/*.tga` 转码）
   - `icons/*.webp`：兵牌、顶栏资源、战斗气泡、经典国策图标（由 `gfx/interface/*.dds` 转码）
   - `leaders/*.webp`：主要国家 1936 年领袖头像（由 `gfx/leaders/*.dds` 转码）
2. `src/data/asset_manifest.json`：素材索引与缺失回退清单。
3. `src/data/map_europe_1936.json`：1936 欧洲州级简化多边形、邻接表、地形、工厂、胜利点、国家配色与初始兵力。

## 四、恢复内置回退地图与清单

如需还原为仓库内置的 55 州 1936 欧洲回退数据集：

```bash
python3 scripts/generate_fallback_europe.py
```

## 五、运行脚本自动化测试

```bash
python3 -m unittest discover -s scripts -p "test_*.py" -v
```
