# App 裡不一致的地方

照著 App 逐頁重畫時遇到的例外：同一種東西在不同頁面長得不同、名稱不同或行為不同，而看不出原因。
供 App 統一設計時挑選；統一後，模擬器這邊也能刪掉對應的特例，改用同一個元件。

- 對照 v4.3.0（2026-12-31）。路徑以 `swift/TigerDuck/` 為起點，`F/` 是 `Features/`。
- 編號沿用第一版清單（v4.2.11），修好的不再列出。沒有檢查 Mac 版、小工具、登入導覽與「新功能」頁。

## 還在的

App 端 2027-01-01 逐項看過（對照 v4.3.0），發版後才從這裡移走：

- 已進 App 的 dev，等下一版：2.13、5.7、6.14、8.1、8.4 到 8.6、8.8 到 8.23。8.3 只有請求頁加了圓點，筆友清單在 320 pt 寬放不下。

下一版重拍時對照的數值：

- 8.6 頂列恢復一般高度，只剩名字。8.8 標籤靠右。8.9 都是 `Tint.grey`。8.10 標題離左緣 16 pt。8.11 切換鈕貼合文字，英文排名 176 pt，中文比 140 窄。
- 8.12 GPA 不計的學分，英文寫 No GPA。
- 8.14 字卡跟著縮回。8.18 整頁不位移。8.20 文字區下緣 812 pt。8.21 固定 32 pt。
- 新行為：空教室的大樓順序是 TR、IB、T4、T3、EE、E1、E2，可長按拖曳，預設選離下一堂課最近且有空教室的那棟（示範帳號是 EE）；新通知、信件、作業 0.6 秒 ease-out 淡入，其他列 0.28 秒 snappy 讓位，第一次載入與換篩選直接顯示。

| # | 現象 | 位置 | 建議 | 模擬器 |
|---|---|---|---|---|
| 5.7 | 「下載的檔案」沒有項目時，整頁底色從清單的灰變成白（亮色才看得出來）。筆友清單在 v4.2.18 用 `.scrollContentBackground(.hidden)` 固定了底色，這頁沒有 | `F/Browser/BrowserDownloadsView.swift:32` | 照筆友清單加上 `.scrollContentBackground(.hidden)` 與底色 | `browser.css` 的 `.browser-downloads` |
| 2.13 | 下載項目的「移除」會刪掉檔案，圖示是垃圾桶；同樣刪檔案，課程檔案寫的是「刪除下載快取」。v4.2.18 起別處的「移除」都是 `minus.circle`，表示只從清單拿掉 | `F/Browser/BrowserDownloadsView.swift:111,116` | 文字改成「刪除」 | 無 |
| 6.14 | 信件列的左滑、長按選單與動作面板都能加旗標，打開信件後右上角的選單沒有 | `F/SchoolMail/MailMessageToolbar.swift:47` | 補上旗標 | 無 |

### v4.3.0 新增，或這次才注意到

| # | 現象 | 位置 | 建議 | 模擬器 |
|---|---|---|---|---|
| 8.1 | 首頁「置頂今日課程」的卡片不理會停課與改時間：停課的課照常顯示，改過時間的還是原來的時段。旁邊的時光機與課表都會標出來，同一張卡片的教室也會跟著改 | `F/Home/Components/TodayCourseCarousel.swift:161` | `times` 改用 `meetings` 的時間，停課時照時光機的卡片標示 | 無 |
| 8.3 | 筆友清單與配對請求可以下拉更新，但沒有狀態圓點，看不出有沒有在更新。其他能下拉更新的頁面都有 `SyncStatusDot` | `F/PenPals/PenPalsView.swift:81`、`F/PenPals/PenPalRequestsView.swift:42` | 標題旁加上 `SyncStatusDot` | 無 |
| 8.4 | 示範帳號檢舉筆友、接受請求、重設連結時，提示都是「示範帳號無法新增筆友」，跟正在做的事對不上 | `F/ClassTable/Sharing/PenPalPrompts.swift:42` | 新增以外的動作另給一句，例如「示範帳號無法使用這項功能」 | 無 |
| 8.5 | 示範帳號按「移除並封鎖」或「拒絕並封鎖」後，封鎖名單仍是空的 | `Stores/PenPalBlocks.swift` | 示範帳號也把人放進名單 | 無 |
| 8.6 | 只分享社團的筆友，課表頁左上角的學期選單是空白的，那一列高了 5.7 pt，右邊仍寫「0 學分」 | `F/ClassTable/Components/ClassTableSemesterBar.swift:17` | 沒有學期時不顯示選單與學分 | `classtable.css` |
| 8.8 | 歷年成績列右邊的成績標籤最窄 64 pt 且置中，窄的標籤（A、B+）右緣跟寬的（待評分）不對齊 | `F/Score/Components/ScoreCourseRow.swift:95` | `frame(minWidth: 64, alignment: .trailing)` | `scores.css` |
| 8.9 | 「待評分」與「停修」在成績列是 `Tint.grey`，點開後的面板是 `textSecondary`，兩個灰不同 | `F/Score/Components/ScoreCourseRow.swift:100`、`ScoreCourseDetailSheet.swift:139` | 都用 `Tint.grey` | `scores.css` |
| 8.10 | 成績面板的「備註」標題比下面的卡片多縮排一次：`SectionHeader` 自己已有左右間距，外面又加了一次 | `F/Score/Components/ScoreCourseDetailSheet.swift:109` | 刪掉外面的 `.padding(.horizontal)` | `scores.css` |
| 8.11 | 排名趨勢的分段控制固定寬 140 pt，英文的 Cumulative 放不下而被截掉 | `F/Score/Components/RankingsTrendCard.swift:39` | 改用 `.fixedSize()` 或較短的字 | 無 |
| 8.12 | 英文的學期排名寫成 Rank 20(11)，括號前少一個空格；GPA 不計的學分英文寫 Skip，看不出意思 | 字串 `score_semester_ranking`、`score_credit_type_not_counted_short` | `Rank %1$s (%2$s)`；`Not counted` | 無 |
| 8.13 | 切換成課程簡稱後，首頁時光機的卡片仍是全名，要離開再回來才更新 | `Models/Domain/CourseTimeSlot.swift:8` | `==` 除了 `id` 也比 `title` | 無 |
| 8.14 | 首頁的卡片曾經變高過（例如正在上課）之後，內容變矮時高度縮不回來，下面的區塊低 1.7 pt，離開首頁再回來才恢復 | `UI/SharedUI/EqualHeightCards.swift:25` | 高度跟著內容更新，不只取最大值 | 無 |
| 8.15 | VoiceOver 念作業時，兩個時間在中文介面用「, 」相連，只有一個時念「、」；時光機改過教室的卡片，教室前多念一個空格 | `F/Home/Components/UpcomingAssignmentRow.swift:93`、`TimeSlider/CourseTimeCard.swift:143` | 都用同一個系統清單格式 | 無 |
| 8.16 | 課程改動的附註：停課、提早上課、延後下課若帶有說明，課程面板不會列出來，只有「附註」類的會 | `F/ClassTable/Components/CourseDetailChanges.swift:77`、`Models/Domain/CourseTimeSlot.swift:51` | `notes` 收進每一種改動的說明 | 無 |
| 8.17 | 課程檔案的 `.txt` 用系統的快速查看開啟，`.md`、程式碼用 App 自己的檢視器，沒有字級與換行可調 | `F/Archive/TextFile.swift:31` | `.txt` 也走 App 的檢視器 | `FilePreview.tsx` |
| 8.18 | 課程的成績頁展開評語時，那一列會被壓扁再彈開，整頁位移 10.67 pt | `F/CourseMoodle/MoodleGradesView.swift:200` | 評語不要放進 `ViewThatFits` 量高度的範圍 | `GradesPage.tsx` |
| 8.19 | 下拉才出現的搜尋欄，搜尋沒有結果再清空後，停在高了 2 到 32 pt 的位置，要再捲一次才歸位 | `UI/SharedUI/PullToRevealSearch.swift:126` | 內容高度改變後再呼叫一次 `settle()` | 無 |
| 8.20 | 信件的原始碼剛打開時，分頁列後面那一段是空白的，捲動後文字才出現；中文原始碼較長，看得最清楚 | `F/SchoolMail/Components/MailSourceTextView.swift` | 讓文字的可見範圍包含分頁列後面 | `MessagePage` 的原始碼從頭就畫到底 |
| 8.21 | 空教室的大樓標題離上方的距離不固定：上面有推薦教室時 40 pt，沒有時 32 pt | `F/EmptyClassroom/EmptyClassroomView.swift:184` | `rooms` 的兩段放進 `VStack(spacing: 0)`，不要讓外層補上預設間距 | `emptyclassrooms.css` |
| 8.22 | 重設課程顏色只替本學期的課重新配色，其他學期的顏色（含使用者自己選的）會一起清掉，沒有提示；正在看舊學期時，兩門課可能變成同色，換學期再回來才分開 | `Stores/CourseColorStore.swift:132`、`UI/Theme/TigerDuckTheme.swift:340`、`Backend/Sync/EditSender.swift:146` | `reassignAll` 只換掉傳入的課程，其餘保留 | `tables.ts` 的 `resetColors` |
| 8.23 | 信件列的日期用手機的真實時間判斷要不要寫年份，其他畫面用 `AppClock`。示範帳號停在 2026-12-15，但從 2027-01-01 起，信件清單的每個日期都多了年份 | `F/SchoolMail/Components/MailRowView.swift:63,64` | `Date()` 改成 `AppClock.now()` | 無，照示範日期不寫年份 |

## 已修好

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
