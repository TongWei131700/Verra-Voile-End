# 每週雷達

使用 Node.js 22.13 以上版本，在後端專案根目錄執行。模型沿用 `DASHSCOPE_API_KEY` 和選填的 `DASHSCOPE_BASE_URL`，可用 `RADAR_MODEL` 覆蓋預設模型。GitHub 搜尋可使用選填的 `GITHUB_TOKEN`。

```sh
node src/radar/cli.cjs --topic agent --save
node src/radar/cli.cjs --topic frontend --save
node src/radar/cli.cjs --topic node --save
```

`--save` 使用後端既有的 MySQL 設定。三個主題各自保留按週歸檔。移除 `--save` 可先查看標準輸出的 JSON。`--raw` 只抓取候選，適用於診斷來源。可將同主題的上週 JSON 傳給 `--baseline`，以估算 GitHub Stars 淨增量。

Mastra 編輯 Agent 會決定查閱哪些已抓取的來源、合併哪些事件和保留幾條。程式驗證輸出結構、來源 ID、重複條目及十條上限。模型或驗證出錯時，該次任務不寫入歸檔。此指令可由現有主機的排程執行。

## 每週郵件

`node src/radar/weekly.cjs 收件地址` 會產出三個主題的簡報、寫入 MySQL，並透過既有 SMTP 設定發送一封純文字摘要。同一收件地址每週只會自動嘗試寄送一次。設定 `RADAR_PUBLIC_URL` 可在信末附上可存取的雷達頁網址。`node src/radar/weekly.cjs --verify-smtp` 只測試 SMTP 連線和認證。
