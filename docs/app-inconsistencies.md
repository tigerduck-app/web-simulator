# App 裡不一致的地方

照著 App 逐頁重畫時遇到的例外：同一種東西在不同頁面長得不同、名稱不同或行為不同，而看不出原因。
供 App 統一設計時挑選；統一後，模擬器這邊也能刪掉對應的特例，改用同一個元件。

- 對照 v4.2.13（2026-12-25）。路徑以 `swift/TigerDuck/` 為起點，`F/` 是 `Features/`。
- 編號沿用第一版清單（v4.2.11），修好的不再列出。沒有檢查 Mac 版、小工具、登入導覽與「新功能」頁。

## 還在的

| # | 現象 | 位置 | 建議 | 模擬器 |
|---|---|---|---|---|
| 2.1 | 登入按鈕都改用 `PrimaryButton` 了，只有設定的登入面板仍是表單的一列。若表單裡刻意如此，可以不改 | `F/Settings/Components/LoginSheet.swift:104` | 確認是否刻意 | 無 |
| 2.8 | 程式碼檢視器的「更多操作」用 `ellipsis.circle`，其他頁都是 `ellipsis` | `F/Archive/TextFileViewer.swift:50` | 改用 `ellipsis` | 只換圖示 |
| 2.10 | 兩種列尾箭頭沒有用 `ButtonDisclosureIndicator`：課程面板的作業是 caption、次要灰；Moodle 作業列表是 footnote 半粗、次要灰的一半 | `F/ClassTable/Components/CourseDetailAssignments.swift:52`、`F/CourseMoodle/MoodleAssignmentsView.swift:43,124` | 改用 `ButtonDisclosureIndicator` | `CoursePage.tsx` 的箭頭 |
| 3.4 | 瀏覽器的登入失敗與憑證錯誤仍用系統 `.red`，其他錯誤是 `Tint.red` | `F/Browser/TigerDuckBrowserView.swift:140`、`F/Browser/BrowserSheets.swift:128,141` | 改用 `Tint.red` | 無 |
| 3.7 | 「TAT」風格的課表磚塊固定是淺色，異動教室與考試標記的橘字卻跟著深色模式變淺：深色下對比只有 1.2（亮色 6.5），幾乎讀不到 | `F/ClassTable/Components/TimetableSoloCell.swift:62,155`、`UI/Theme/Color+Extensions.swift:54` | 磚塊上的字與標記固定用亮色模式的橘 | 照 App 畫 |
| 3.8 | 「Apple」風格的次要文字用系統的 `.secondary`，在空教室詳情的半高面板上會依玻璃變淡，拉到全高又變深；其他風格是固定的 `textSecondary` | `F/EmptyClassroom/Components/RoomDaySheet.swift:51,66`、`UI/Theme/VisualStylePolicy.swift:97` | 面板上改用固定的次要色 | `emptyclassrooms.css` 的 `.room-day` |
| 4.8 | 教學評量是分頁卻用系統的 `insetGrouped` 清單，其他分頁都是卡片。瀏覽器選單與空教室列表自己畫列，分隔線較細 | `F/CourseEvaluation/CourseEvaluationView.swift:25` | 選一種 | `browser.css`、`emptyclassrooms.css` |
| 5.3 | 載入失敗都改用 `LoadFailureView` 了，只有瀏覽器的憑證錯誤仍是系統樣式 | `F/Browser/TigerDuckBrowserView.swift:183` | 一起改 | 無 |
| 6.9 | 設定的搜尋框是系統清單的一列，下緣兩角被清單的圓角再裁一次，比上緣圓；公告、信箱與資訊系統的上下一樣 | `F/Settings/SettingsView.swift:39` | 這一列不要被裁，或四頁一致 | `settings.css` 的 `clip-path` |
| 6.8 | 搜尋框的提示在 Moodle 各頁與設定只寫「搜尋」，公告、信箱與資訊系統會寫出要搜什麼 | `F/CourseMoodle/MoodleMembersView.swift:214`、`MoodleDiscussionsView.swift:107`、`MoodleMaterialsView.swift:79` | 寫出要搜什麼 | 無 |
| 觸控 | 加課「有空的節次」每一格實測 51x13，遠小於 44 pt | `F/ClassTable/Components/CourseSearchFilterView.swift:268` | 可拖過多格來選，但單點仍難按中 | 無 |
| 觸控 | 空教室的大樓與節次按鈕高 37.6，沒有用 `TouchArea` 放大；同款的信箱資料夾按鈕有 | `F/EmptyClassroom/Components/BuildingSection.swift:71`、`PeriodPicker.swift:107` | 一起放大 | `MailScreen.tsx` 的 `touch-area` |

## 已在 v4.2.13 修好

1.1 到 1.7、2.2 到 2.7、2.9、3.1 到 3.3、3.5、3.6、4.1 到 4.7、5.1、5.2、5.4、5.5、6.1 到 6.7、第 7 節全部，以及其餘的觸控範圍。

## 這些不用改

看起來像例外，其實是 iOS 的行為：導覽列按鈕寬度隨圖示不同、面板半開時按鈕縮成 34.6、只有一列的清單變成膠囊形、
同一個開關或分段控制在中英文差零點幾 pt。
