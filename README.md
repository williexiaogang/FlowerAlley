# FlowerAlley · 数字花境

Three.js 与 GLSL 实时生成的粒子花境：十三种花共用一套参数协议。
花形由 `src/generators.js`（原有四种）与 `src/generators-extra.js`（新增九种）采样成点云，
开花动画在顶点着色器里完成，没有模型与贴图下载。

## 运行

    npm install
    npm run dev        # 本地开发
    npm run build      # 产物在 dist/，base 为相对路径，可直接静态托管

## 花形实验室

- 选择花冠或瓣尖后，点选 24 枚花色之一，也可使用自定义颜色。首次选择瓣尖色时渐变强度为 85%，调回 0% 可关闭渐变。色板是花色的近似值，粒子叠加会改变屏幕上的亮度。
- “奇想花形”可调整花冠旋扭、波浪幅度与波峰数量。随机变形和清除变形只修改这三个值，保留花色和原始结构。首次改变波峰数量时若幅度为零，会自动设为 45%。
- 点击“定格盛开”暂停在第 6 秒。各花种的参数在本次页面会话中独立保存，刷新后恢复默认。

## 场景构成

- 每种花有独立的远景与天气粒子，见 `src/garden.js`。向日葵保留叶序螺旋，山茶与兰花保留叶脉网。
- 底栏可选择专属运镜、随机运镜或自由旋转。专属运镜按花种取景，随机模式从该花的镜头列表中每 12 秒换一次，连续两轮不会重复。镜头路径见 `src/camera.js`。
- 录制会从当前自动镜头的第 0 秒开始，期间锁定运镜。自由旋转模式下录制采用该花的专属运镜，结束后恢复原视角。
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
