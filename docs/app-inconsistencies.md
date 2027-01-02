# App 裡不一致的地方

照著 App 逐頁重畫時遇到的例外：同一種東西在不同頁面長得不同、名稱不同或行為不同，而看不出原因。
供 App 統一設計時挑選；統一後，模擬器這邊也能刪掉對應的特例，改用同一個元件。

- 對照 v4.3.2（2027-01-02）。路徑以 `swift/TigerDuck/` 為起點，`F/` 是 `Features/`。
- 編號沿用第一版清單（v4.2.11），修好的不再列出。沒有檢查 Mac 版、小工具與登入導覽。

## 還在的

8.26 到 8.30 是 v4.3.1 留下的，8.32 起是 v4.3.2 新增、或這次才注意到的。

| # | 現象 | 位置 | 建議 | 模擬器 |
|---|---|---|---|---|
| 8.26 | 從歷年成績的標題列打開「等第對照」時，先在畫面中間停一塊小面板約 0.35 秒，再跳到右邊放大。從課程頁的工具列打開則直接長出來。v4.3.2 仍然一樣，停約 0.4 秒 | `F/Score/Components/GradeScaleButton.swift:24`、`UI/ViewHelpers/View+CompactPopover.swift:5` | 原因還沒找到；兩處用的是同一個元件，差別只在按鈕外層的 `headerCircle()` | 無，直接從按鈕長出來 |
| 8.27 | 課程裡的 Moodle 頁面，右上角都有設定選單，只有作業與成績頁換成「等第對照」後就沒有了 | `F/CourseMoodle/MoodleAssignmentsView.swift:29`、`MoodleGradesView.swift:59` | 兩個都放，或把等第對照收進同一個選單 | 無 |
| 8.28 | 同一門課，成績面板的標題是學校的課名，課表面板是使用者自己改的課名 | `F/Score/Components/ScoreCourseDetailSheet.swift:20,42`、`F/ClassTable/Components/CourseDetailSheet.swift:32,90` | 都用使用者改過的課名 | `CourseSheet.tsx` 的 `SheetCourseName` |
| 8.30 | 「新功能」頁面圓點的 VoiceOver 文字寫在程式裡，其他文字都在字串檔 | `F/Updates/WhatsNewPageViews.swift:222` | 移到字串檔 | `WhatsNew.tsx` 的 `Dots` |
| 8.32 | 結束筆友時，筆友頁的那一列先從清單拿掉再問，按取消才回來；課表清單的同一個動作，那一列問的時候還留在原處 | `F/PenPals/PenPalsView.swift:112`、`F/ClassTable/Sharing/ClassTableListView.swift:205` | 兩處用同一種 | `SwipeRow` 的 `hard` 兩種都要處理 |
| 8.33 | 「捨棄變更」在功能列、信件規則與檢舉頁是紅色，在寫信頁是一般的藍色 | `UI/SharedUI/EditorCancelButton.swift:13`、`F/SchoolMail/MailComposeView.swift:217` | 寫信頁也用 `role: .destructive` | 無 |
| 8.34 | 新增信件規則要填內容才能按「加入」，新增公告規則什麼都沒選也能按「完成」。示範帳號到不了公告規則，只看了程式碼 | `F/SchoolMail/MailMuteRuleEditor.swift:116`、`F/Bulletins/Components/SubscriptionRuleEditorView.swift:130` | 沒有任何條件的公告規則也先擋下 | 無 |
| 8.35 | 取消訂閱社團的紅色垃圾桶跟其他刪除長得一樣，但滑到一半就會執行，其他的要滑到底 | `F/ClassTable/Components/ClubSubscribeSheet.swift:94` | 換一個圖示，或同樣滑到底才執行 | 無 |
| 8.36 | 編輯功能列的預覽用功能全名，真正的功能列用短名稱。英文的信箱在預覽裡是「School…」，在功能列是「Mail」 | `F/Settings/Components/TabEditorView.swift:191`、`App/ContentView.swift:214` | 預覽也用 `tabBarDisplayName` | 無 |
| 8.37 | 把功能拖出功能列時，底板立刻消失，卡片卻是慢慢出現，中間有一瞬間只剩浮在空中的字 | `F/Settings/Components/TabEditorView.swift:320` | 底板跟著同一個動畫換 | `TabEditor.tsx` 的 `data-turned` |
| 8.38 | 功能列已滿時，清單裡的加號都是灰色，只有手指拖著的那張卡片是藍色 | `F/Settings/Components/TabEditorView.swift:299` | 拖著的也照是否已滿決定 | 無 |
| 8.39 | 沒有 Moodle 顏色的課程，自己的課表用 Moodle 的十色，同學的課表仍用舊的色盤，同一門課兩邊顏色不同 | `Stores/ColorState.swift:96,228` | 兩邊都用 `moodleCourseColor(forCourseNo:)` | `tables.ts` 的 `moodleColors` |
| 8.40 | 上面的十色照課號分配，不避開重複。示範帳號上學期有三門課是同一個綠色，兩門是同一個棕色 | `UI/Theme/TigerDuckTheme.swift:108` | 同一學期內遇到重複時往下找一個沒用過的 | 無，照著重複 |
| 8.41 | 同一份作業的分數，首頁是彩色外框裡的「72」，課程裡是灰色的「72 / 100」 | `F/Home/Components/UpcomingAssignmentRow.swift:86`、`F/CourseMoodle/MoodleAssignmentsView.swift:97` | 用同一種寫法，空間不夠時再省略滿分 | 無 |
| 8.42 | 縮放的百分比按鈕按了會回到 100%。課名字體大小與信件的有把這件事告訴 VoiceOver，瀏覽器的只念數字，前兩者的說法也不同 | `F/Browser/BrowserMenu.swift:163`、`F/Settings/Components/FontSizeSettingsView.swift:44`、`UI/SharedUI/TextSizeControl.swift:22` | 三處都用 `text_size_reset` | `ZoomButtons` 的 `reset` 可以不填 |
| 8.43 | 圖標「TD」與「td」只差大小寫，VoiceOver 念起來一樣 | `UI/Theme/AppIcon.swift` | 其中一個換名字 | 無 |
| 8.44 | 示範帳號按「在 Moodle 開啟」只會看到「自動登入失敗」。這版替它做了一頁示範的 Moodle，但瀏覽器先去登入，走不到那一頁 | `Account/Demo/DemoPortal.swift:15`、`F/Browser/BrowserSignIn.swift:49`、`F/Browser/BrowserSessionSignIn.swift:24` | 示範帳號不登入，直接載入 | 無，照現狀顯示登入失敗 |

## 已修好

- v4.3.2：8.24、8.25、8.29、8.31。
- v4.3.1：2.13、5.7、6.14、8.1、8.3 到 8.6、8.8 到 8.23。
- v4.3.0：沒有動到上面的舊項目。
- v4.2.18：2.11、2.12、3.4、3.9、3.10、5.6、6.8、6.10、6.12，課程時間卡的小字，空教室日期選單的觸控範圍。其中 2.11 的網址列、3.4 的按鈕與圖示、3.10 的短面板、5.6 的加課照下面的決定不改。
- v4.2.17：沒有動到上面的舊項目。2.12、5.6、6.11、6.12 與動畫是這版新增或這次才注意到的。
- v4.2.15：沒有動到上面的項目。新增的「顯示退選課程」與旁邊的開關一致。
- v4.2.14：2.8、2.10、3.7、3.8、6.9，加課「有空的節次」的格子（51x13 變成 53x34），空教室大樓按鈕的觸控範圍。舊清單說節次按鈕也太小，實測高 49.7，是寫錯了。
- v4.2.13：1.1 到 1.7、2.2 到 2.7、2.9、3.1 到 3.3、3.5、3.6、4.1 到 4.7、5.1、5.2、5.4、5.5、6.1 到 6.7、第 7 節全部，以及其餘的觸控範圍。

## 這些不用改

看起來像例外，其實是 iOS 的行為：導覽列按鈕寬度隨圖示不同、面板半開時按鈕縮成 34.6、只有一列的清單變成膠囊形、
同一個開關或分段控制在中英文差零點幾 pt。

以下是逐項看過後決定維持現狀的（2026-12-29；6.13、8.2 與 8.7 是 2027-01-01）：

| # | 現象 | 為什麼不改 |
|---|---|---|
| 2.1 | 設定的登入面板，登入按鈕是表單的一列，不是 `PrimaryButton` | 整個面板是系統表單，按鈕照系統表單的樣子 |
| 2.11 的網址列 | 瀏覽器網址列仍用系統的 `.contextMenu` | 整頁只有這一個選單，不會有別的選單的列被推進來；裡面的分享也是系統元件 |
| 3.4 的按鈕與圖示 | 憑證頁的「接受風險並開啟」與錯誤圖示是系統紅 | 按鈕的紅跟系統一致，單獨的圖示也用系統紅；`Tint.red` 只給需要對比的文字 |
| 3.10 的短面板 | 信件動作、移動信件、連結確認、首頁的新增區塊，半高時是玻璃 | 跟官方「郵件」一樣。實色留給字多、常開的面板：課程、社團、空教室、加課、顏色、筆友代碼、憑證提示 |
| 4.8 | 教學評量用系統的 `insetGrouped` 清單，瀏覽器選單與空教室列表自己畫列 | 教學評量是整頁的清單，跟設定同一類；瀏覽器選單的面板要貼齊內容高度，空教室列表是頁面裡的卡片，都不是整頁清單，分隔線也已是系統的 `Divider()` |
| 5.3 | 瀏覽器的憑證錯誤不用 `LoadFailureView` | `LoadFailureView` 的主要動作是重試，憑證錯誤重試沒有用 |
| 5.6 的加課 | 加課沒有結果時是系統的 `ContentUnavailableView` | 那是搜尋的狀態，系統搜尋頁就是這個樣子 |
| 8.7 | 課表格子裡的英文課名會斷在單字中間再被截掉，例如 Managemen/t | `Text` 本來就會先縮字，只有調低最小字級才會改變斷行，字會太小 |
| 6.13 | 中文介面的新郵件與信件內文，副本與密件副本寫 Cc、Bcc | 中文會讓那一列折行 |
| 8.2 | 從通知或筆友清單打開筆友頁沒有返回鈕，從課表清單打開有 | 從別頁進到的同類頁面都不放返回鈕 |
| 6.11 | 加課的節次頁全選空堂後，會同時有兩個「清除」 | 下方按鈕在選取與清除之間切換；右上角的要留著，只選了部分節次時才清得掉 |
