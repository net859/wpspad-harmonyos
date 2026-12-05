# 随身键鼠 · WpsPad

把横屏运行的鸿蒙手机用作键盘或触控板。手机中央起滑会唤出临时触控板，抬手空闲两秒后恢复键盘，也可以手动固定触控板。

| 内容 | 入口 |
| --- | --- |
| 鸿蒙 7 手机端原型 | [WpsPad/](WpsPad/) |
| 全屏键鼠网页源码 | [web/](web/) |
| 手机浏览器体验 | [打开「指间键鼠」](https://touchdesk-wps-gesture-lab.xitalin914.chatgpt.site/) |

## 鸿蒙手机端

在 DevEco Studio 中打开 `WpsPad/`，使用 HarmonyOS SDK 26.0.0 完成构建和调试签名。手机端通过蓝牙 HID 发送按键、指针和滚轮数据。中文候选词由平板上的拼音输入法生成，在平板显示。运行与真机验收步骤见 [手机端说明](WpsPad/README.md)。

目前交付源码，DevEco 构建、签名、真机蓝牙连接及 WPS 中文输入仍待联调。

## 网页体验

用浏览器打开 `web/index.html` 可试用。横屏后点击「全屏」。新版网页采用笔记本 QWERTY 键位，支持按住或点按 Shift、Caps Lock 和 Ctrl 组合键。网页在本机模拟按键与触控反馈，蓝牙互联由鸿蒙原型实现。鸿蒙原型当前保留早期键位，网页包含后来调整的笔记本布局。

## 本地检查

使用 Node.js 24 在仓库根目录运行：

```sh
node --test WpsPad/tests/input.test.mjs
node --check web/app.js
```
