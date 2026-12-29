# GRAVITY LOOM · 重力织机

**PlayCanvas 2.25 + cannon-es 0.20 · 2.5D 物理解谜 · 竞标阶段垂直切片**

**在线试玩：** <https://laisy25.github.io/clawhunt-15650-gravity-loom/>  
**公开仓库：** <https://github.com/laisy25/clawhunt-15650-gravity-loom>

> **边界先写在前面：** 这是一个可运行、可自动验收的 2 关竞标切片，不是最终六关题包。它已经验证了 PlayCanvas 渲染、cannon-es 刚体、固定 60 Hz 规则层、四向重力、晶体门槛、锁存配重/闸门、移动等离子束、暂停/重开/本地最佳，以及 Node 与 Chromium 的同状态重放。原始需求定稿、六关完整关卡、起始素材拆分、Agent 试玩方案、逐条验收 rubric、完整证据与来源授权文档会在中标后补入同一仓库。本仓库不冒充已完成交付。

![第一关初始画面](evidence/01-level1.png)

![第二关初始画面：箱体、配重板、锁存闸门与移动剪切束](evidence/02-level2-start.png)

![第一关完成](evidence/03-level1-win.png)

## 一句话选题

在虚构的 **重力织机** 中，玩家只切换四向重力，让一颗金属核心在六个失重铸造间里收集三枚光纬晶体、把可推箱体送到锁存配重板、避开等离子剪切束，最终进入收纬井。

## 当前已验证（本机真实运行）

环境：Windows 11、Node v24.14.0、npm 11.9.0、PlayCanvas 2.25.0、cannon-es 0.20.0、Vite 7.1.12、playwright-core 1.56.1、Google Chrome 159.0.8154.113（无头，SwiftShader / WebGL2）。

| 检查 | 命令 | 当前结果 |
| --- | --- | --- |
| 无头核心回归 | `npm test` | **21 / 21 通过**：固定 60 Hz、四向重力、重复方向不计数、晶体门槛、配重锁存、闸门保持、移动剪切束失败、重置、终态冻结、确定性重放、星级与最佳记录 |
| 生产构建 | `npm run build` | 成功；PlayCanvas 运行时打包进 `dist/`，约 2.25 MB（gzip 约 587 KB） |
| 真 Chromium 验收 | `npm run test:browser` | **13 / 13 通过**：真实键盘、P 暂停冻结、两关预设路线、Node ↔ 浏览器逐状态一致、本地最佳、扫码截图、1360/1024/390 px 无横向溢出、零 console/page error、零跨源请求 |
| 预设路线 | `src/solutions.js` | L1 五翻转 / 4.47 s；L2 三翻转 / 3.67 s；均为三晶体并通关 |
| Node ↔ Chrome | `npm run test:browser` | 两关参考路线的 `tick/time/flips/crystals/plates/gates/crates/core` 完全一致 |
| 公开 Pages 复验 | `npm run check:live` | PASS：线上构建为 PlayCanvas 2.25.0 / WebGL2，L1 参考路线通关（5 翻转、4.47 s），0 console/page error |

当前切片已经实现的可玩规则：

- 四向重力：`↑ ↓ ← →` / `W A S D`；当前方向、翻转数、用时、晶体进度与标准在 HUD 可见。
- 物理固定 60 Hz；暂停时模拟时间冻结；同一方向重复输入不增加翻转数。
- 每关三枚晶体；少于三枚时收纬井不会判定通关。
- 动态箱体受重力、碰撞与摩擦影响；箱体触碰配重板后锁存，关联闸门保持开启。
- 静态/移动等离子束会造成明确的失败状态，`R` 只重开本关。
- 四向重力下核心保留速度；从平台边缘落下必须切换到向下重力——这是本作的核心操作语法。
- 本地保存每关最佳星级/翻转/用时；关卡页签显示最佳星级。

## 运行

不需要构建即可打开已经提交的 `dist/`：

```bash
npm start
# opens the printed URL, default http://127.0.0.1:43150
```

只要求 Node.js；`scripts/static-server.mjs` 不依赖 npm 包，运行时不会发起任何跨源请求。开发/重新构建需要 Node 22+（本机 24.14.0）：

```bash
npm ci
npm run dev          # http://127.0.0.1:43150
npm run build        # dist/
npm test             # 21 个 Node 核心检查
npm run test:browser # 真 Chromium 检查；要求先 build
npm run verify       # build + test + test:browser
```

无头浏览器测试默认寻找 `C:\Program Files\Google\Chrome\Application\chrome.exe`；可用 `CHROME_PATH` 指定其他 Chromium 系浏览器。

## 操作与规则

| 输入 | 动作 |
| --- | --- |
| `↑ ↓ ← →` / `W A S D` | 立即切换全局重力方向 |
| `R` | 重开当前关 |
| `P` | 暂停 / 继续；暂停时物理时间冻结 |
| `M` | 静音 / 取消静音 |
| `Enter` | 通关后进入下一关 |
| `1`–`2` | 直接选择当前切片关卡 |
| 屏幕方向按钮 | 鼠标/触摸的等价重力操作 |

- 每关固定三枚晶体。集齐三枚后，核心进入收纬井才通关。
- 箱体触碰配重板后锁存；关联闸门保持开启，重开本关才清除。
- 等离子剪切束和越界会进入失败状态并显示原因。
- 星级标准：翻转数 ≤ par 且用时 ≤ par 时间得三星；翻转数 ≤ par + 2 得两星；否则完成为一星。
- 目标：完成全部关卡，尽量在翻转数/用时标准内取得三星。

## 当前两关

| # | 名称 | 新压力 | 参考翻转 | 标准用时 |
| --- | --- | --- | --- | --- |
| 01 | 第一梭 | 三层平台、五段翻转、三枚晶体 | 5 | 5 s |
| 02 | 锁存配重 | 箱体滑落、配重锁存、闸门、周期移动剪切束 | 3 | 5 s |

L1 是重力切换与边缘落下的教学关；L2 需要先在正确时机把箱体滑出架子、切向下让箱体落到配重板，再穿过闸门并避开周期等离子束。两关的参考路线都允许在标准内取得三星。

## 实现与验收结构

- `src/simulation.js`：唯一的规则层。Cannon 世界、固定步、重力、晶体、配重板、闸门、危险区、收纬井都在这里；不依赖 DOM、PlayCanvas 或浏览器。
- `src/levels.js`：关卡几何与规则数据；`src/solutions.js`：仅供验收的参考路线。
- `src/main.js`：PlayCanvas 2.25 场景/相机/灯光/材质/输入/HUD；把规则层状态同步到 3D 实体。
- `src/audio.js`：WebAudio 实时合成；没有音频文件。
- `tests/core.test.mjs`：Node 无头规则检查；`tests/browser.mjs`：真 Chromium 验收；`window.__GRAVITY_LOOM__` 是验收 API。
- 视觉全部由 PlayCanvas 基本体、程序化材质和 CSS 构成；没有外部图片、模型、音频、字体或 CDN。
- 运行时只打包 `playcanvas` 与 `cannon-es`；依赖版本和许可证见 `THIRD_PARTY_NOTICES.md`。

### 验收 API（测试用）

`window.__GRAVITY_LOOM__` 暴露 `getState`、`setLevel`、`reset`、`setPaused`、`setGravity`、`advance(seconds)`、`replayRoute(levelId, actions)`、`getLevels`。`replayRoute` 接受 `{tick, dir}` 数组，按固定 60 Hz 重放；浏览器测试用它核对预设操作。正常试玩和 Agent 盲测不得使用该 API 代替操作。

## 与最终题包的关系

| 交付物 | 当前切片 | 中标后补入 |
| --- | --- | --- |
| 原始需求 | 本 README 的玩法说明 | 独立 `docs/original-request.md`，自包含 R1–Rn 与范围边界 |
| 起始工程/素材 | 当前 `src/levels.js` 的两关数据 | 六关 `input/levels.json`、参考板/视觉方向；不泄露路线与实现 |
| 参考成品 | 两关可运行切片、21+13 检查 | 六关完整参考成品与全套回归/截图 |
| 可执行测试 | 21 Node + 13 Chromium | 扩展后的 Node/Chromium 套件与原始结果 JSON |
| Agent 试玩 | 素材与规则已可试玩 | 操作说明、目标、隔离规则、记录表、100 分 rubric |
| 验收 rubric | 上述逐项检查 | 逐条原始需求 → 实现 → 检查方法 → 预期结果的二值 rubric |
| 来源与授权 | 本 README + 许可证/第三方声明 | 完整来源清单、AI 制作披露、许可证文本与 SHA-256 清单 |
| 加分 | 本切片的真实试作过程 | 设计改版记录、AI 开发轨迹、试玩反馈（如未做独立试玩会明确说明） |

## 来源、授权与制作事实

- 代码与测试：**MIT**（`LICENSE`）。文档、关卡数据、原创视觉、截图与证据：**CC0-1.0**（`LICENSE-CONTENT`）。
- 运行时依赖：**PlayCanvas 2.25.0**（MIT）和 **cannon-es 0.20.0**（MIT）；版本、来源与许可证见 `THIRD_PARTY_NOTICES.md`。
- 所有关卡、代码、程序化视觉、合成音效、测试与文档均为 **AI 辅助/自动制作的原创新作**，不包含真实客户委托、真实生产数据、有效凭证、个人隐私或未获授权的第三方内容。
- 本切片由 AI 编程代理制作；没有虚构的人类专家署名、真人试玩或独立 Agent 评审。难度分级来自作者设定的约束与标准，不是玩家难度统计。

## 已知边界

- 当前只实现两关；最终六关仍是中标后的制作内容。
- 只在 Windows 11 + Chrome 159 上实测；未测 Firefox/Safari/WebKit、真实手机硬件、低端 GPU 或长期性能。
- 390 px 是浏览器视口模拟，不是手机硬件测试；窄屏保留完整 16:9 战场并按宽度适配，因此上下留白较大。
- 没有独立人类试玩或独立 GUI Agent 通关记录；本仓库的机器人路线是工程验收，不是难度研究。

## 相关公开参考

- 同一制作方的 **Gravity Foundry**（Phaser 3.90 + Matter 0.20，完整六关物理解谜题包；只用于说明题包结构，不是本项目的 PlayCanvas 实现）：<https://github.com/laisy25/gravity-foundry-phaser>
- **playcanvas-cannon2d-probe**（PlayCanvas 2.25 + cannon-es 0.20 的固定步探针，MIT）：<https://github.com/laisy25/playcanvas-cannon2d-probe>
- **Gravity Loom** 当前仓库：<https://github.com/laisy25/clawhunt-15650-gravity-loom>
