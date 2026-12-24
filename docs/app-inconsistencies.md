# App 裡不一致的地方

照著 TigerDuck v4.2.11 逐頁重畫時遇到的例外：同一種東西在不同頁面長得不同、名稱不同或行為不同，而看不出原因。
供 App 之後統一設計時挑選；統一後，模擬器這邊也能把對應的特例刪掉，改用同一個元件。

- 路徑以 `swift/TigerDuck/` 為起點，`F/` 是 `Features/`。只寫檔名的，檔名在 App 裡是唯一的。行號是 v4.2.11 的。
- 尺寸單位是 pt。標「實測」的來自 App 在 iPhone 18 Pro 模擬器上的元素框，其餘讀自原始碼。
- 「模擬器」一欄是 App 統一後，這個 repo 可以刪掉或合併的地方。
- 沒有檢查 Mac 版、小工具、登入導覽與「新功能」頁。
- 2026-12-25 對照 v4.2.12：第 1 節與第 6 節逐項看過原始碼，全部仍在，只有行號稍有移動。預計在 v4.2.13 調整。

## 1. 比較像缺陷，建議先看

| # | 現象 | 位置 | 建議 |
|---|---|---|---|
| 1.1 | 三處用 `Color.accentColor`，它不吃 `.tint(...)`，所以使用者換了主題色，這三處仍是系統藍。`GPATrendChart.swift:12` 的註解已寫明這件事 | `F/ClassTable/Components/CourseSearchFilterView.swift:318`、`F/CourseEvaluation/CourseEvaluationFormView.swift:134`、`F/Browser/BrowserSheets.swift:217` | 改用 `.tint` |
| 1.2 | 信箱的資料夾標籤加了兩次內距（12/4 之外 `glassChip` 又加 12/8），實測 92x42，其他頁的標籤約 32 高 | `F/SchoolMail/Components/MailFolderChipBar.swift:69-71`、`UI/Theme/View+GlassEffect.swift:8-12` | 改用 `presetChip`，見 2.2 |
| 1.3 | （輕微）討論區、成績載入完成但沒有內容時，整頁空白。課程頁平常不會列出沒有內容的項目（`MoodleCourseStore.swift` 的 `sectionRows`），所以只有停在那一頁、重新整理後內容剛好被清空才會看到 | `F/CourseMoodle/MoodleForumsView.swift:17`、`MoodleGradesView.swift:17` | 補 `EmptyStateView`，可以最後再做 |
| 1.4 | 寫信頁有兩個按鈕都叫「加入附件」，只靠迴紋針與照片圖示區分，VoiceOver 唸起來相同 | `F/SchoolMail/MailComposeView.swift:93-98` | 照片那個另取名稱 |
| 1.5 | 重新登入橫幅的 X 沒有輔助使用名稱；收件人標籤的 X 唸成「名字 ×」，其他地方都是「移除 …」 | `UI/SharedUI/NTUSTReauthErrorBanner.swift:26-33`、`MailRecipientTokenField.swift:138` | 補「關閉」與「移除 名字」 |
| 1.6 | 公告訂閱規則的編輯頁只有「完成」，按返回會默默丟掉修改；信箱的靜音規則有「取消」與「完成」 | `F/Bulletins/Components/SubscriptionRuleEditorView.swift:119`、`F/SchoolMail/MailMuteRuleEditor.swift:99-108` | 兩者用同一種結束方式 |
| 1.7 | 下拉搜尋框（v4.2.12 新增）：往下拉開時放手有 0.3 秒動畫，往上推收起時放手卻直接跳到收好的位置。實測公告頁。確認是缺陷，v4.2.13 修復；模擬器先照有動畫的樣子做 | `UI/SharedUI/PullToRevealSearch.swift` 的 `phaseChanged` 會呼叫有動畫的 `settle()`，疑似緊接著的 `scrolled(by:)` 或 `rest()` 又直接設定了位置 | 收起也用同一個動畫 |

## 2. 按鈕

| # | 通常的樣子 | 例外 | 建議 | 模擬器 |
|---|---|---|---|---|
| 2.1 登入 | 沒有通則，五個畫面五種做法 | 信箱：滿版玻璃、載入時轉圈取代文字（`MailLoginCard.swift:119-124`）。圖書館：依文字寬，實測 108x34、「登入圖書館」、轉圈在文字旁（`LibraryLoginForm.swift:58-97`）。未登入頁：滿版 `.borderedProminent`（`LoginRequiredView.swift:44-50`）。設定：表單的一列（`LoginSheet.swift:103-120`）。登入導覽：`.borderedProminent` 大尺寸 | 一個主要按鈕元件，內含 `LoadingButtonLabel` | `ui/fields.css` 的登入樣式、`course.css` 的 `.assignment-submit-button` |
| 2.2 篩選標籤 | `presetChip`：內距 12/8、主要文字色（公告、空教室） | 信箱：見 1.2，另外選取時半粗、未選取為灰字，也不跟隨視覺風格設定 | 用 `FilterChipBar`，保留它的 `.isSelected` | `mail.css` 的 `.mail-chip` |
| 2.3 重試 | `.bordered`（5 處以上） | 玻璃、副標半粗（空教室 `EmptyClassroomView.swift:163`、圖書館 `LibraryView.swift:160`）；`.borderedProminent`（瀏覽器 `TigerDuckBrowserView.swift:139,191`） | 一個重試按鈕，橫幅裡用小尺寸 | `.browser-retry` 等三處 |
| 2.4 浮動按鈕 | 沒有通則 | 寫信：56 圓、有色玻璃、一般字重（`MailListHeader.swift:54`）。編輯個人資料：56 圓、實色、半粗、陰影 0.2（`MoodleMemberView.swift:112-124`）。在 Moodle 開啟：實色膠囊、陰影 0.3（`MoodleScreenParts.swift:46-67`）。公告原文連結：同樣的膠囊又寫一次（`BulletinDetailView.swift:147-159`） | 圓形與膠囊各一個 `FloatingButton`，材質相同 | `mail.css`、`course.css` 三處 |
| 2.5 面板裡的關閉鈕 | 導覽列上的文字「關閉」 | 圓形 X：教室 34、內文字級（`RoomDaySheet.swift:53-63`）；信件動作 30、副標字級（`MailRowActionsSheet.swift:47-56`） | 一個 `SheetCloseButton`，觸控區 44 | `mail.css:41`、`emptyclassrooms.css:70` |
| 2.6 取消與套用 | 文字 | 主題漸層編輯是 X 與打勾（`AccentGradientEditor.swift:47-58`），同一組設定裡的分頁編輯是「取消」「套用」（`TabEditorView.swift:166-174`）；掃描頁的關閉是 X（`ClassTableImportScannerView.swift:73`） | 統一用文字 | 無 |
| 2.7 移除標記 | 紅底白 X，`.title3`，實測 23x23（首頁編輯） | 分頁編輯用 `.caption`，實測只有 14x14（`TabEditorView.swift:229`）；漸層色用 `minus.circle.fill`、`.title2`、26x26 | 一個移除標記，觸控區 44 | 三處的大小（`RemoveBadge`） |
| 2.8 右上角圓鈕 | `HeaderMenuButton` | 「更多」頁的齒輪另外寫了一份（`MoreView.swift:118-146`）；信件頁用 `ellipsis.circle`（`MailMessageToolbar.swift:58`），其他頁用 `ellipsis` | 用 `headerCircle()`，圖示統一 | 無 |
| 2.9 開啟外部連結的圖示 | `arrow.up.right.square` | 沒有方框：`SourceCodePickerView.swift:46`、`InformationSystemView.swift:216`、`MoodleFileRow.swift:187`、`CourseSyllabusView.swift:95`。實心方框：`CourseDetailSheet.swift:149` | 統一成一種 | 只換圖示 |
| 2.10 列尾箭頭 | 系統清單的箭頭 | 手刻的有五種：caption 三級灰（`UpcomingAssignmentRow.swift:34`）、caption 次要灰（`EventRowView.swift:46`、`SettingsAboutSection.swift:83`）、footnote 半粗（`ArchiveNodeRow.swift:27`、`BrowserMenu.swift:81`）等 | 一個 `DisclosureChevron` | 各頁的箭頭尺寸 |

### 觸控範圍明顯小於 44 pt（實測）

| 控制項 | 大小 |
|---|---|
| 加課「有空的節次」每一格 | 51x13 |
| 分頁編輯的移除 | 14x14 |
| 首頁編輯的加號 | 16x16 |
| 「全部複製」「載入圖片」 | 48x14 |
| 附件的開啟、分享 | 26x17、19x23 |
| 收件人標籤的移除 | 20x19 |
| 「一鍵填寫」 | 60x18 |
| 社團顏色方塊 | 22x22 |
| 顯示密碼 | 24x24 |

設定的儲存空間與瀏覽器下載清單已經有 44x44 的寫法可以沿用（`StorageSettingsView.swift:119-124`）。

## 3. 顏色

| # | 現象 | 位置 | 建議 |
|---|---|---|---|
| 3.1 | 逾期的紅有兩種。`badgeRed` 是固定的 #FF3B30；`badgeRedText` 會隨深淺色調整 | 前者：`UpcomingAssignmentRow.swift:132`、`AssignmentStatus.swift:31`、`CourseDetailAssignments.swift:31`。後者：`MoodleAssignmentSummaryCard.swift:65`、`MoodleAssignmentDetails.swift:79` | 文字一律用 `badgeRedText` |
| 3.2 | 警告的橘有三種再加一種黃：`.orange`、`schoolOrange`（固定的 #FF9500）、`Tint.orange`（淺色下 #9C4900），圖書館則是 `.yellow` | `LoadFailureView.swift:13`、`MailWarningBanner.swift:15`、`MailRowView.swift:44`、`LibraryView.swift:153` | 一個 `warning` 色 |
| 3.3 | 成功的綠有兩種：系統 `.green` 與 `Tint.green`（淺色下 #196F3D） | 前者：`UpcomingAssignmentRow.swift:130`、`AssignmentStatus.swift:29`、`CourseEvaluationView.swift:215`。後者：成績、空教室、公告推播 | 一個 `success` 色 |
| 3.4 | 錯誤文字多半用系統 `.red`，成績用 `Tint.red`（淺色下 #AF3427） | `LoginSheet.swift:100`、`MailLoginCard.swift:83`、`MailComposeView.swift:49,105`、`ScoreCourseRow.swift:97` | 一個 `error` 色 |
| 3.5 | 正在上課的標示：今日課程是綠色膠囊，課表頁是紅點 | `TodayCourseCarousel.swift:211-216`、`CurrentClassCard.swift:17-19` | 選一種 |
| 3.6 | 課程色的濃度：今日課程 0.15、目前課程 0.22、課表格 0.3、時光機 0.55 與 0.6。可能是刻意的，請確認 | `TodayCourseCarousel.swift:238`、`CurrentClassCard.swift:51`、`VisualStylePolicy.swift:114`、`CourseTimeCard.swift:212-215` | 訂出兩級 |

## 4. 卡片、圓角、標籤與字級

| # | 通常的樣子 | 例外 | 建議 | 模擬器 |
|---|---|---|---|---|
| 4.1 卡片材質 | `presetCard`（約 40 處），跟隨視覺風格設定 | 直接用 `glassCard()` 的有 15 處：首頁、更多、行事曆、圖書館、目前課程、信箱登入、分頁編輯。切到 iOS 風格時，只有這些頁還是帶陰影的玻璃 | 改用 `presetCard` | 無 |
| 4.2 卡片圓角 | 18（`CornerRadius.lg`） | 24：推薦教室（`SuggestionCard.swift:40`）、圖書館 QR（`LibraryQRCodeView.swift:41`）、寄送倒數（`MailSendHoldBar.swift:66`）。16：時光機（`CourseTimeCard.swift:193`）。26 與 18 並用：瀏覽器選單（`BrowserMenu.swift:108,260`） | 用同一級 | `.best`、`.pass`、`.hold-card` |
| 4.3 卡片內距 | 16（`cardPadding`） | 12：成績頁的卡片與課程重點卡（`StudentHeaderCard.swift:29`、`CreditSummaryBento.swift:49`、`CourseDetailFacts.swift:185`）。14：時光機（`CourseTimeCard.swift:122`） | 訂出一般與緊湊兩級 | 各頁的 `padding` |
| 4.4 警告橫幅 | 沒有通則 | 重新登入：平面、圓角 12（`NTUSTReauthErrorBanner.swift`）。圖書館：玻璃、黃三角、置中對齊（`LibraryView.swift:146-169`）。信箱：`presetCard`、橘三角、靠上對齊（`MailWarningBanner.swift`）。Moodle：從上方落下、三秒消失（`MoodleRefreshFailureNote.swift`） | 一個橫幅元件 | 四處樣式 |
| 4.5 小標籤 | `TintBadge`：膠囊、內距 6/2、底色 12% | 「我」是圓角 4 的方塊、4/1（`MoodleMembersView.swift:318-324`）；興趣與公告標籤各自手寫 8/3；「已撤下」手寫且底色 20%（`BulletinCardView.swift:39-43`）；「重要」在列表是 6/2，內頁變成 8/4（`BulletinDetailView.swift:164`） | `TintBadge` 分大小兩級 | `course.css`、`bulletins.css` |
| 4.6 面板標題 | `Typography.title`（title2 粗體） | 課程面板用 `.title` 粗體（`CourseDetailSheet.swift:216`）；教室面板用 `.largeTitle`（`RoomDaySheet.swift:43`）；信件主旨是 title2 半粗（`MailMessageParts.swift:33`） | 用同一級 | `.title-1` 只剩少數使用 |
| 4.7 大數字 | 圓體、等寬數字（成績、課程重點卡） | 作業剩餘時間與得分用一般字體（`MoodleAssignmentSummaryCard.swift:67`、`MoodleAssignmentGradeSection.swift:41`） | 一個數字樣式 | 無 |
| 4.8 清單 | 系統的 `insetGrouped` | 瀏覽器選單（列高 52）與空教室列表（列高 50）自己畫列，分隔線較細、內縮不同。教學評量是分頁卻用系統清單，其他分頁都是卡片 | 選一種 | `browser.css:101-105`、`emptyclassrooms.css:36-38` |

## 5. 空白、失敗與提示

| # | 通常的樣子 | 例外 | 建議 |
|---|---|---|---|
| 5.1 沒有內容 | `EmptyStateView`：圖示 48、標題 | 空教室：卡片、圖示 34（`ClassroomStateViews.swift:9-26`）。時光機：小圖示、40% 與 50% 的淡字（`TimeSliderSection.swift:120-131`）。另有系統的 `ContentUnavailableView` | `EmptyStateView` 加「緊湊」與「卡片」兩種 |
| 5.2 同一句話不同圖示 | 「目前沒有課程」在課表頁是書本 | 時光機是打勾（`TimeSliderSection.swift:122`） | 用同一個圖示 |
| 5.3 載入失敗 | `LoadFailureView`：三角形、標題、說明、重試 | Moodle：離線時換成 `wifi.slash`、沒有標題（`MoodleScreenParts.swift:15-28`）。空教室：卡片（`EmptyClassroomView.swift:157`）。瀏覽器：系統樣式。教學評量：套用空白頁的樣子，沒有重試鈕（`CourseEvaluationView.swift:112`） | 一個元件，帶離線狀態，一律可重試 |
| 5.4 複製後 | `CopyButton`：提示加觸覺回饋 | 分享連結：圖示變打勾 1.5 秒（`ClassTableShareSheet.swift:97-117`）。憑證：打勾 1.4 秒，沒有語音（`BrowserSheets.swift:186`）。瀏覽器「複製連結」：完全沒有回饋（`TigerDuckBrowserView.swift:75`） | 都走 `CopyButton` |
| 5.5 只有一個按鈕的提示 | 「收到！」 | 「知道了」、「確認」，教學評量是第四個 key `action_ok`。英文前兩者都是 Got it | 用同一個 key |

## 6. 行為

| # | 現象 | 位置 | 建議 |
|---|---|---|---|
| 6.1 | 標為已讀：信箱是往右滑，公告是往左滑，圖示與顏色相同 | `MailListRows.swift:105`、`BulletinRows.swift:69` | 公告改成往右滑 |
| 6.2 | 刪除信件：在信件頁會先問，在列表滑動則直接移到垃圾桶 | `MailMessageView.swift:112`、`MailRowActions.swift:92-101` | 選一種；可復原，建議都不問 |
| 6.3 | 登出：學校帳號會先問，圖書館與信箱按一下就登出 | `SettingsSheets.swift:35`、`SettingsAccountSection.swift:49,61`、`LibraryView.swift:138` | 三者一致 |
| 6.4 | 移除同學課表會先問，刪除自己的課、公告規則、取消訂閱社團都不問 | `ClassTablePersonDialogs.swift:20`、`TimetableCourseMenu.swift:74`、`BulletinNotificationSettingsView.swift:98`、`ClubSubscribeSheet.swift:93` | 至少刪除課程要問 |
| 6.5 | 確認刪除有兩種樣式：置中的 alert 與從按鈕長出的 confirmationDialog。移除同學用前者，結束筆友用後者，兩者在同一個檔案 | `ClassTablePersonDialogs.swift:20,32` | 選一種 |
| 6.6 | 「忽略課程所有作業」在首頁是紅色的破壞性動作，在課表是一般動作 | `UpcomingAssignmentsView.swift:127`、`TimetableCourseMenu.swift:86` | 可復原，建議都用一般 |
| 6.7 | 挑顏色即時生效，編輯漸層要按套用 | `ColorPickerSheet.swift`、`AccentGradientEditor.swift:52` | 請確認是否刻意 |
| 6.8 | 搜尋：公告、信箱、Moodle 用自己的 `SearchField`，設定、加課、社團用系統的 `.searchable`。框內提示在 Moodle 只寫「搜尋」，公告、信箱與資訊系統會寫出要搜什麼 | `BulletinsView.swift:96`、`SettingsView.swift:52`、`SearchSheetChrome.swift:30` | 頁面與面板各訂一種 |

## 7. 文案

| # | 現象 | 建議 |
|---|---|---|
| 7.1 | 還原預設有四種說法：回復預設、恢復預設、回復預設值、重設為預設值（`class_table_rename_revert`、`tab_editor_reset_default`、`settings_font_size_reset_button`、`settings_api_endpoint_reset_action`） | 都用「回復預設值 / Reset to default」 |
| 7.2 | 破壞性按鈕多半寫出動作（刪除、移除、取代），重置課表與重新配色只寫「確認」（`ClassTableEditDialogs.swift:33`、`PageSettingsSections.swift:77`） | 寫出動作 |
| 7.3 | `course_detail_due_prefix` 的中文用半形冒號「截止:」 | 改全形 |
| 7.4 | 英文按鈕與標題多半只有句首大寫（Delete account、Export screenshot），少數每個字都大寫：Fill All、Not Selected、Replace Your Answers?、Share or Save、Actual Size、檔案檢視器的 Dark Theme、Line Numbers、Wrap Lines。同一個信箱有 School Mail 與 School mail 兩種 | 功能名稱之外一律句首大寫 |
| 7.5 | 完整句子有的有句號，有的沒有（`class_table_reset_message`、`settings_server_push_footer`） | 一律加上 |
| 7.6 | 同一份作業的截止日有三種寫法：課程面板只有月日，Moodle 列表是月日與時間，作業頁再加星期 | 一個共用的格式 |
| 7.7 | 月日有的補零有的不補：Moodle 是 `MM/dd`，其他是 `M/d`（`Date+Formatting.swift:62-72,126`） | 用 `M/d` |

## 8. 這些不用改

看起來像例外，其實是 iOS 的行為：導覽列按鈕寬度隨圖示不同、面板半開時按鈕縮成 34.6、只有一列的清單變成膠囊形、
同一個開關或分段控制在中英文差零點幾 pt。

## 9. 模擬器自己的重複

App 沒有不一致，是這個 repo 寫了兩次。

- 已合併：課程與社團活動面板的重點卡、可複製的欄位、顏色條（`ios/ui/detail.tsx`）；未讀圓點、移除標記、色盤按鈕、
  重新排列的把手（`ios/ui/controls.tsx`）。移除標記的大小仍照 App 分三種，等 2.7 統一後才能只留一種。
- 待合併：瀏覽器的空白與失敗畫面。
