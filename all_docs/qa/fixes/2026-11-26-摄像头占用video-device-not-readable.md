# 修复：直播时 video device not readable

| 项 | 内容 |
|----|------|
| 日期 | 2026-11-26 |
| 项目 | 实时数字人 |
| 全局 ID | 无 |
| 症状 | 正在直播时开视频，报 `video device not readable`，连接失败 |
| 根因 | Windows 摄像头独占；`publishLocalVideoStream` 失败被当成整通 RTC 失败。数字人远端流并不需要本机摄像头。 |
| 修法 | 本地摄像头失败只关预览并中文提示，继续入会订阅远端；错误文案识别 `video device not readable`。 |
| 如何避免下次 | 本机采集失败 ≠ 通话失败；远端与本地采集解耦。 |
