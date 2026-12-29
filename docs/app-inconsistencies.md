# App 裡不一致的地方

照著 App 逐頁重畫時遇到的例外：同一種東西在不同頁面長得不同、名稱不同或行為不同，而看不出原因。
供 App 統一設計時挑選；統一後，模擬器這邊也能刪掉對應的特例，改用同一個元件。

- 對照 v4.2.17（2026-12-29）。路徑以 `swift/TigerDuck/` 為起點，`F/` 是 `Features/`。
- 編號沿用第一版清單（v4.2.11），修好的不再列出。沒有檢查 Mac 版、小工具、登入導覽與「新功能」頁。

## 還在的

| # | 現象 | 位置 | 建議 | 模擬器 |
|---|---|---|---|---|
| 2.1 | 登入按鈕都改用 `PrimaryButton` 了，只有設定的登入面板仍是表單的一列。若表單裡刻意如此，可以不改 | `F/Settings/Components/LoginSheet.swift:104` | 確認是否刻意 | 無 |
| 2.11 | 長按選單有兩種做法：首頁作業、課表與課程檔案用 App 自己的 `appContextMenu`，討論串、成績、下載項目與瀏覽器網址列仍用系統的 `.contextMenu`。`AppContextMenu.swift` 的註解寫明一律用前者，因為後者開過一次後會把變動的列推進別的選單 | `F/CourseMoodle/MoodleDiscussionsView.swift:56`、`MoodleGradesView.swift:108`、`F/Browser/BrowserDownloadsView.swift:104`、`BrowserBar.swift:153` | 改用 `appContextMenu` | 無 |
| 3.4 | 瀏覽器的登入失敗與憑證錯誤仍用系統 `.red`，其他錯誤是 `Tint.red` | `F/Browser/TigerDuckBrowserView.swift:140`、`F/Browser/BrowserSheets.swift:128,141` | 改用 `Tint.red` | 無 |
| 3.9 | 分隔線有三種深淺：課程各頁在 v4.2.14 改成系統的 `Divider()`，公告內文、行事曆與郵件內文仍疊一層次要灰，公告標籤上方那條是次要灰的 0.4 | `F/Bulletins/Components/BulletinDetailView.swift:30,91`、`F/Calendar/CalendarTabView.swift:50`、`F/SchoolMail/MailMessageView.swift:132` | 都改成 `Divider()` | 各頁的 `hr` |
| 3.10 | 半高面板的底有兩種：課程、社團、空教室與加課在 v4.2.14 固定用 `backgroundPrimary`；信件動作、移動信件、連結確認與首頁的新增區塊沒有設，半高時是玻璃，拉到全高才變實色 | `F/SchoolMail/MailRowActionsSheet.swift`、`F/SchoolMail/Components/MailLinkConfirmation.swift`、`F/Home/HomeView.swift` | 加上 `.presentationBackground(Color.backgroundPrimary)` | `overlays.css` 的 `.glass-sheet` |
| 4.8 | 教學評量是分頁卻用系統的 `insetGrouped` 清單，其他分頁都是卡片。瀏覽器選單與空教室列表自己畫列，分隔線較細 | `F/CourseEvaluation/CourseEvaluationView.swift:25` | 選一種 | `browser.css`、`emptyclassrooms.css` |
| 5.3 | 載入失敗都改用 `LoadFailureView` 了，只有瀏覽器的憑證錯誤仍是系統樣式 | `F/Browser/TigerDuckBrowserView.swift:183` | 一起改 | 無 |
| 6.8 | 搜尋框的提示在 Moodle 各頁與設定只寫「搜尋」（加課篩選的系所也是），公告、信箱與資訊系統會寫出要搜什麼 | `F/CourseMoodle/MoodleMembersView.swift:254`、`MoodleDiscussionsView.swift:107`、`MoodleMaterialsView.swift:79`、`F/ClassTable/Components/CourseSearchFilterView.swift:197` | 寫出要搜什麼 | 無 |
| 6.10 | 儲存空間裡，英文介面的零寫成「Zero KB」，其他大小都是數字（中文是「0 KB」）；不到 1 KB 時中文介面也出現英文的「821 byte」。這是系統格式器的預設 | `F/Settings/Components/StorageUsage.swift:29`、`MoodleFilesCacheSection.swift:12` | 關掉 `allowsNonnumericFormatting`，單位限用 KB 以上 | `storage.ts` 的 `bytes` |
| 2.12 | 「移除筆友」在課表清單與筆友清單的滑動按鈕是 `minus.circle`，在課表選單是 `person.badge.minus` | `F/ClassTable/Sharing/PenPalListView.swift:28`、`ClassTableListView.swift:212`、`ClassTableSwitcher.swift:145` | 選一個 | 無 |
| 5.6 | 筆友清單沒有筆友時用系統的 `ContentUnavailableView`，公告、信箱、課表、成績等頁的空狀態是 App 自己的 `EmptyStateView`。加課、下載項目與空的壓縮檔也是系統樣式。此外，移除最後一位筆友後，整頁底色會從清單的灰變成白（亮色才看得出來） | `F/ClassTable/Sharing/PenPalListView.swift:36`、`Components/AddCourseSheet.swift:124,126`、`F/Browser/BrowserDownloadsView.swift:34`、`F/Archive/ArchiveBrowser.swift:81` | 改用 `EmptyStateView`，並固定底色 | `NothingFound` 的 `icon`、`nothingfound.css` 的 `.page-empty` |
| 6.11 | 加課的節次頁把所有空堂都選起來後，下方的「選取所有空堂」變成「清除」，與右上角的「清除」同時出現，功能也相同 | `F/ClassTable/Components/CourseSearchFilterView.swift:243,252` | 下方按鈕全選後停用，或拿掉右上角的 | 無 |
| 6.12 | 筆友清單每列右側的三個圖示表示開放對方看什麼，畫面上沒有文字說明，要點進去才知道意思 | `F/ClassTable/Sharing/PenPalListView.swift:79` | 加一行說明 | 無 |
| 動畫 | 課程頁的時間卡展開時，單行的小字跟著卡片左緣移動，和淡入的大字疊在一起約 0.3 秒；`lineWidth` 的註解寫的是小字應留在原位。另外程式指定 `smoothSpring`，錄影量到的卻是系統的 ease（卡片 0.47 秒、被蓋住的地點卡 0.28 秒），原因沒有查 | `F/ClassTable/Components/CourseDetailFacts.swift:178,199-208`、`ExpandableCard.swift:54,71` | 確認是否刻意 | `springs.ts` 的 `card`、`covered` |
| 觸控 | 空教室的日期選單高 34，`contentShape` 只到膠囊本身；同一頁的大樓按鈕在 v4.2.14 用 `TouchArea` 放大了 | `F/EmptyClassroom/Components/PeriodPicker.swift:47` | 改用 `TouchArea()` | 無 |

## 已修好

- v4.2.17：沒有動到上面的舊項目。2.12、5.6、6.11、6.12 與動畫是這版新增或這次才注意到的。
- v4.2.15：沒有動到上面的項目。新增的「顯示退選課程」與旁邊的開關一致。
- v4.2.14：2.8、2.10、3.7、3.8、6.9，加課「有空的節次」的格子（51x13 變成 53x34），空教室大樓按鈕的觸控範圍。舊清單說節次按鈕也太小，實測高 49.7，是寫錯了。
- v4.2.13：1.1 到 1.7、2.2 到 2.7、2.9、3.1 到 3.3、3.5、3.6、4.1 到 4.7、5.1、5.2、5.4、5.5、6.1 到 6.7、第 7 節全部，以及其餘的觸控範圍。

## 這些不用改

看起來像例外，其實是 iOS 的行為：導覽列按鈕寬度隨圖示不同、面板半開時按鈕縮成 34.6、只有一列的清單變成膠囊形、
同一個開關或分段控制在中英文差零點幾 pt。
