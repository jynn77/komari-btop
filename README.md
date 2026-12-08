# komari-btop

**btop++ 风格的全字符监控看板**，为 [Komari](https://github.com/komari-monitor) 而写。所有内容都由等宽字符画出来：十字框线、分段量表、盲文点阵波形、字符状态栏；面板下方是一池流动的字符水面与锦鲤。

> 灵感来自 [wildalley/komari-theme-btop](https://github.com/wildalley/komari-theme-btop) 与 [aristocratos/btop](https://github.com/aristocratos/btop)：把它重做成严格对齐的字符网格版本，并接上 xiao.sh 同款字符水面。

## 预览

![fleet 视图](preview.png)

![monitor 视图](preview-monitor.png)

## 视图

顶栏三个热键页签，对应 btop 的三重终端视图：

| 键 | 视图 | 内容 |
| --- | --- | --- |
| `1` | **fleet** | 集群汇总条 + 节点总表（CPU / MEM / DISK 量表、网速、负载、运行时长）+ 全集群带宽波形 |
| `2` | **monitor** | 单机终端：CPU 盲文波形、内存/交换/磁盘量表、系统信息、上下行波形、三网延迟字符网格 |
| `3` | **details** | 诊断象限：system / load / network / billing 四块规格表 + 延迟网格 |

`↑↓` 选择节点，`enter` 进入 monitor，`esc` 回到 fleet，`p` 切换深浅配色。

## 字符网格

界面里没有 canvas 画图，也没有图片：

- **框线**用 `┌ ─ ┐ │ └ ┘` 字符，长度随面板自适应（`lib/Frame.tsx`）；
- **量表**是 `[████░░░░]` 与百分比，占用 ≥50% 转蓝、≥65% 转黄、≥85% 转红（`components/Meter.tsx`）；
- **波形**是盲文点阵 `⣿⣦⣀`，2×4 点/字符，由真实采样数据生成，按字符格计算宽高（`lib/braille.ts`）；
- **延迟条**是 `▂▃▄▅` 低高度方块，颜色沿用同一套阈值（`components/PingGrid.tsx`）。

文字层与水面共用同一张网格（`--cw` / `--lh`，由 `lib/charGrid.ts` 实测），水面的文字避让遮罩（`lib/charMask.ts`）会在文字下方清空字符，所以水是从字缝里流过去的，而不是糊在内容背后。

## 主题设置

| 键 | 说明 |
| --- | --- |
| `site_title` | 顶栏标题，留空用站点名 |
| `color_mode` | `dark` 黑底霓虹青 / `light` 一池淡水的纸面（水面青蓝波纹 + 白色锦鲤，访客也能用 `[p]` 临时切换） |
| `light_tone` | light 用哪张纸：`lavender` 淡灰紫纸（默认）/ `paper` 暖白纸配墨青框线 |
| `pond_water` | 水面纹理浓淡：`faint` / `normal` / `bold` |
| `pond_koi` | 锦鲤浓淡：`off` / `faint` / `normal` / `bold` |
| `show_aggregate` | fleet 顶部的集群汇总条 |
| `footer` | 底部状态栏中段文字，留空不显示 |
| `show_price` | details 视图显示资费，关闭则改显示探测点列表 |
| `show_ping` / `ping_hours` | 三网延迟网格与 1 / 6 / 24 小时窗口 |
| `pond` / `koi_follow` | 字符水面开关、点击让锦鲤游过去 |
| `crt` | 扫描线与暗角 |

## 开发

```bash
npm ci
npm run dev -- --host 127.0.0.1 --port 5192   # 开发；?demo=1 无需后端即可预览
npm run lint && npm test
npm run pack:komari                          # 构建并打包成可上传的 zip
```

`?demo=1` 会加载内置的假数据（含 1 小时历史与延迟记录），`&settings={"color_mode":"light"}` 可以覆盖任意主题设置，方便截图。

## 致谢

- [aristocratos/btop](https://github.com/aristocratos/btop)：布局、配色与量表阈值的出处
- [wildalley/komari-theme-btop](https://github.com/wildalley/komari-theme-btop)：本主题的改造起点
- [xiao.sh](https://xiao.sh)：字符水面与锦鲤的观感来源，`src/vendor/ascii-koi` 为其重写版

MIT License.
