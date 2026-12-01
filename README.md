# Ammima's Masala 3D

一個可部署到 Netlify 的 Vite + TypeScript + Three.js 網站。首頁的 3D 香料罐（`public/models/jar.glb`）在電影感的暖色燈光下呈現：桌機會隨游標產生分層視差，手機則緩慢自動漂移；向下捲動時罐子會轉動並上升，周圍搭配漂浮香料粒子。不支援 WebGL 2、偏好減少動態、開啟省流量或低階裝置會改顯示靜態圖片。

## 本機啟動

```bash
npm install
npm run dev
```

## 部署到 Netlify

將此專案推送到 GitHub 後，於 Netlify 建立新的網站並連結該 repository。設定已寫在 `netlify.toml`：建置指令為 `npm run build`，發佈目錄為 `dist`。

## 3D 模型

罐子模型由 `tools/jar-model.ts` 以程式產生，再匯出成壓縮過的 GLB（meshopt 幾何壓縮、WebP 貼圖，約 61 KB）。修改標籤或造型後重新產生：

1. `npm run dev`，開啟 `/tools/export-jar.html`，按下按鈕下載 `jar.raw.glb`
2. 將檔案放到 `tools/out/jar.raw.glb`
3. `npm run model:optimize`（輸出到 `public/models/jar.glb`），再用 `npm run model:inspect` 檢查

若改用專業建模的 GLB，直接取代 `public/models/jar.glb` 即可；若檔案使用 Draco 或 KTX2 壓縮，需在 `src/scene.ts` 的 GLTFLoader 加上對應的解碼器。
