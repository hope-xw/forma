# Safari 与 iOS Simulator

**2026-12-14 · iOS Simulator 环境**。下列命令仅用于新建的模拟器，需要 Xcode 和 iOS 26.2 模拟器运行时。使用 XCUITest 触摸指令，模拟器需显示软件键盘。模拟器冷启动如出现 Safari 欢迎页，先在临时设备完成首次启动。结果只代表该模拟器。

从仓库根目录运行，保留本地服务到本轮结束。重跑将刷新 `output/playwright/mobile-pilot/`，归档副本不变。

```sh
npm run build
node scripts/check-mobile-pilot.mjs
node docs/evidence/2026-12-14/mobile-pilot/simulator/replay/serve.cjs > output/playwright/mobile-pilot/safari.jsonl
```

服务仅监听本机回环。45871 和 45872 是明暗订单，45873 是带返回的副本，45874 是反馈表单，45875 是未改的 Aura。服务在 HTML 中追加监听器，将滚动、焦点、视口、颜色及点击事件记入 JSONL。只接收模拟邮箱，`POST /api/feedback` 的约定响应为 201。关闭服务用 Ctrl+C。

另开终端，从以下文件所在目录执行，运行六组 XCUITest。屏幕截图和命令输出保存在临时目录。

```sh
(
set -eu
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
work=$(mktemp -d /private/tmp/forma-mobile-3b.XXXXXX)
cp -R Pilot.swift Pilot.xcodeproj "$work/"
cd "$work"
echo "$work"
id=$(xcrun simctl create Forma3B com.apple.CoreSimulator.SimDeviceType.iPhone-17 com.apple.CoreSimulator.SimRuntime.iOS-26-2)
trap 'xcrun simctl shutdown "$id" || true; xcrun simctl delete "$id"' EXIT
xcrun simctl boot "$id"
xcrun simctl bootstatus "$id"
xcrun simctl launch "$id" com.apple.mobilesafari
result=0
xcodebuild -project Pilot.xcodeproj -scheme Pilot -destination "platform=iOS Simulator,id=$id" -destination-timeout 10 -derivedDataPath ./DerivedData -parallel-testing-enabled NO -maximum-concurrent-test-simulator-destinations 1 -resultBundlePath run.xcresult test || result=$?
xcrun xcresulttool export attachments --path run.xcresult --output-path run-shots
exit "$result"
)

```

首次修复后的一轮没有为每次打开追加随机查询参数，后续轮次追加了 `run` 参数以区分新页面。无论 XCUITest 的断言成功与否，都需要核对事件记录。两主题按序各出现一次 Open、Back、Home；副本切换前后检查偏移、当前画板与触发焦点；表单要求键盘可见、失焦收起、一次本地提交及状态文字。观察到页面重载时保留对应测试输出与系统日志。

复跑 iOS 17.5 时，将上面唯一的创建设备命令换成以下命令。17.5 的本次记录先单独跑两次原稿，再跑其余五项。这里提供的通用脚本每次执行六项各一次。Safari 对原稿桌面官网只检查目标存在，滚动返回使用独立副本。

```sh
id=$(xcrun simctl create Forma3B17 com.apple.CoreSimulator.SimDeviceType.iPhone-15 com.apple.CoreSimulator.SimRuntime.iOS-17-5)
```
