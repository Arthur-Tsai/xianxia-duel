# 仙霞對決

原創修仙題材 5v5 MOBA，可雙人聯機，也可單人對電腦。角色、地圖、模型、音效皆為原創，並由程式生成。

- 直接玩：https://arthur-tsai.github.io/xianxia-duel/ （手機、電腦皆可）
- 手機：左手搖桿、右手技能鍵；直拿時畫面會自動轉橫
- 開發：`npm install`、`npm run dev`（http://localhost:5210）
- 測試：`npm test`
- 平衡統計：`npm run balance`（電腦互打 24 場，約 2–3 分鐘；`node scripts/balance.js 8` 可少跑幾場）
- 選角立繪：`src/art/<角色代號>.webp`（768×1024），可直接換成自己的圖；目前的圖以 FLUX.1-schnell 在本機產生，提示詞在 `scripts/art/gen.py`
- 打包：`npm run build`，產生單一檔案 `dist/index.html`，可離線雙擊開啟
- 部署：推送到 `main` 後，GitHub Actions 會測試並發佈到 GitHub Pages

| 檔案 | 內容 |
| --- | --- |
| `src/heroes.js` | 英雄數值與技能 |
| `src/items.js` | 裝備與推薦出裝 |
| `src/map.js` | 地圖、牆壁、草叢、尋路 |
| `src/sim.js` | 對戰規則（不含畫面） |
| `src/ai.js` | 電腦玩家 |
| `src/models.js`、`src/view.js` | 3D 模型與畫面 |
| `src/touch.js`、`src/screen.js` | 手機觸控操作、直向自動轉橫 |
| `scripts/touch-check.js` | 觸控自檢（開發版載入後執行 `touchCheck()`） |
| `src/icons.js` | 技能圖示 |
| `src/main.js`、`src/audio.js` | 操作、介面、音效 |
