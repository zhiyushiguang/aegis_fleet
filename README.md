# 陆行舰队 · AEGIS

[进入在线展馆](https://zhiyushiguang.github.io/aegis_fleet/) · [盖亚与短片《迁徙纪》](https://zhiyushiguang.github.io/aegis_fleet/#gaiaViewer) · [舰艇图鉴](https://zhiyushiguang.github.io/aegis_fleet/#registry)

穿过盐漠、风暴与永冻之地，跟随二十型陆行舰继续迁徙。可以拖动查看三维模型，用滚轮或双指缩放。盖亚展馆提供陆行、浮航、展开与升空四种形态，以及 40 秒的 1080p 影片。

## 三段互动体验

- [盖亚 · 黑启动](https://zhiyushiguang.github.io/aegis_fleet/experiences/blackstart/) — 在主电网熄灭后恢复城市供电。
- [走进方舟](https://zhiyushiguang.github.io/aegis_fleet/experiences/ark/) — 穿过四个舱室，记录移动城市的日常。
- [深海回声](https://zhiyushiguang.github.io/aegis_fleet/deep-echo/) — 驾驶潜航器采集三份记录并安全返航。[操作说明与下载](deep-echo/README.md)

使用支持 WebGL 2 的新版浏览器。声音可以手动开启，存档保存在当前设备的浏览器中。深海回声在启动游戏时才载入约 48 MB 资源。

## 本地运行

本仓库可以作为静态站点直接部署。下载并解压完整仓库后，在根目录运行 `python -m http.server 8080 --bind 127.0.0.1`，然后打开 <http://127.0.0.1:8080/>。自建服务器需支持 WebAssembly 的 `application/wasm` 类型，推荐支持视频分段请求。

## 第三方许可

[Three.js](assets/vendor/THREE-LICENSE.txt) · [Godot](deep-echo/GODOT-LICENSE.txt) · [Godot 第三方声明](deep-echo/GODOT-COPYRIGHT.txt) · [Noto Sans SC](deep-echo/game/assets/OFL.txt)
