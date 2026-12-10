# FlowerAlley · 数字花境

Three.js 与 GLSL 实时生成的粒子花境：十三种花共用一套参数协议。
花形由 `src/generators.js`（原有四种）与 `src/generators-extra.js`（新增九种）采样成点云，
开花动画在顶点着色器里完成，没有模型与贴图下载。

## 运行

    npm install
    npm run dev        # 本地开发
    npm run build      # 产物在 dist/，base 为相对路径，可直接静态托管

## 场景构成

- 远景是叶序螺旋：与花瓣同源的黄金角点阵（`createPhyllotaxisGeometry`），花朵落在螺旋中心的空眼里。
- 中景是叶脉网：六片大叶子的主脉、弓形侧脉与细脉（`createVeinGeometry`），用光点沿脉铺成、不画叶缘，开花推进时退到主体之后。
- 界面按标本图版设计：细线图框、拉丁学名、12 格花期刻度，帧率不再显示在画面上（见 `window.__METRICS__`）。

## 花种

「花瓣 / 裂片」滑杆的范围与标签跟着花种走；当前花种读不到的参数（例如新花都不用的「花筒比例」）会自动收起。

| 花 | 拉丁学名 | 花瓣滑杆 | 层数滑杆的含义 |
| --- | --- | --- | --- |
| 山茶 | Camellia japonica | 花瓣 / 裂片 3–12 | 花瓣层数 |
| 水仙 | Narcissus pseudonarcissus | 花瓣 / 裂片 3–12 | 花瓣层数 |
| 风铃草 | Campanula medium | 花瓣 / 裂片 3–12 | 花瓣层数 |
| 茑萝 | Ipomoea quamoclit | 花瓣 / 裂片 3–12 | 花瓣层数 |
| 向日葵 | Helianthus annuus | 舌状花 8–34 | 舌状花轮数 |
| 樱花 | Prunus serrulata | 花瓣 3–8 | 花瓣轮数 |
| 郁金香 | Tulipa gesneriana | 花被片 3–8 | 固定内外两轮 |
| 绣球 | Hydrangea macrophylla | 小花花瓣 3–6 | 花序饱满程度（小花数与花球大小） |
| 荷花 | Nelumbo nucifera | 花瓣 5–12 | 花瓣轮数 |
| 百合 | Lilium auratum | 花被片 3–8 | 固定内外两轮 |
| 蒲公英 | Taraxacum officinale | 种子数量 16–72 | 每颗种子冠毛的轮数 |
| 兰花 | Phalaenopsis aphrodite | 花朵数量 1–5 | 花朵沿花序的分布范围 |
| 彼岸花 | Lycoris radiata | 小花数量 3–9 | 小花轮数 |

蒲公英只画绒球：每颗种子从花托长出瘦果、喙与冠毛，铺成一颗球，再随风散去；「花冠颜色」是冠毛的颜色。

## 工具

    npm run preview:flowers      # 把全部花种投影成对照 PNG（每 4 种一张，上排盛放、下排半开，左列正面、右列斜视），输出到 preview-shots/
                                # 只画指定花种：node scripts/preview-flowers.mjs sunflower tulip
    npm run preview:bellflower   # 把风铃草点云投影成 PNG（侧视 / 看花口 / 俯视，盛放与半开），输出到 preview-shots/
    npm run bench:generators     # 测量四种花全部几何体的生成耗时
    node scripts/verify-content.mjs   # 无头浏览器自检（可渲染、无报错、无 404、循环首尾一致），需要 Python + Pillow

## 成片下载

「成片」按钮由 `src/scene.js` 里 `flowerDefinitions[...].download` 控制。
把 MP4 放进 `public/` 后，把对应花种的 `download` 改成文件名即可恢复按钮。

## URL 参数

    ?flower=bellflower   # 初始花种：camellia | narcissus | bellflower | cypress | sunflower | cherry | tulip | hydrangea | lotus | lily | dandelion | orchid | spiderlily
    ?t=7                 # 停在第 7 秒（盛放）并暂停
    ?capture=1           # 录制模式：隐藏界面，使用预设运镜
