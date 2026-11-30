# Ammima's Masala 3D

一個可部署到 Netlify 的 Vite + TypeScript + Three.js 網站。首頁的 3D 香料罐會依游標位置產生細緻轉動，並搭配漂浮香料粒子。

## 本機啟動

```bash
npm install
npm run dev
```

## 部署到 Netlify

將此專案推送到 GitHub 後，於 Netlify 建立新的網站並連結該 repository。設定已寫在 `netlify.toml`：建置指令為 `npm run build`，發佈目錄為 `dist`。
