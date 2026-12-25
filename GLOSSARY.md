# TigerDuck Simulator

The browser copy of the TigerDuck apps that the organization's sites embed. It is drawn with web technology and measured against the real app.

## The copy

**Simulator** (模擬器):
The interactive copy of a TigerDuck app that runs in the browser on the demo account's data. The app's code decides when the two differ.
_Avoid_: Demo, emulator, mock, phone

**Platform** (平台):
The edition of the app a simulator copies: iOS or Android. Each is a simulator of its own.
_Avoid_: OS, device, variant

**Screen** (畫面):
One state of the app the demo account can reach inside it, including a sheet, a menu, an alert or an open swipe action.
_Avoid_: Page, view, route

**Demo account** (示範帳號):
The made-up student whose data every screen shows, the same one App Review signs in with.
_Avoid_: Test account, guest account

## Embedding

**Host** (嵌入網站):
A site that shows a simulator inside one of its own pages.
_Avoid_: Client, consumer, parent

**Frame** (手機外框):
The drawn phone body around a simulator's screen. It belongs to the embed, not to the simulator.
_Avoid_: Shell, bezel, device

**Poster** (封面圖):
The still picture of a screen a host shows before a simulator runs, and in its place when it cannot.
_Avoid_: Placeholder, thumbnail, preview

## Fidelity

**Reference version** (基準版本):
The released app version a simulator copies: the newest release tag, never a development branch.
_Avoid_: Target version, latest

**Reference device** (基準機):
The Xcode simulator the reference version runs on: the newest mainstream iPhone Pro on the newest stable Xcode. Always say this for Apple's simulator, since "simulator" alone means ours.
_Avoid_: Simulator, test device, VM

**Reference shot** (基準圖):
A picture of a screen taken on the reference device, which the simulator's own is compared with.
_Avoid_: Golden, baseline, snapshot
