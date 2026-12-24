# 大屏照片目录

把现场要放映的照片放在这里，也可以在这里新建子文件夹。

- 支持格式：`jpg`、`jpeg`、`png`、`webp`、`avif`
- 画面顺序按文件名自然排序，例如 `01.jpg`、`02.jpg`、`10.jpg`
- 竖图会在全屏满版画面里居中偏上裁切，横图居中裁切；建议主体放在画面中间

## 添加或更换照片后

在项目根目录运行：

```powershell
node tools/build-photo-list.mjs
```

脚本会生成 `photos/photos.json`，大屏页（`screen.html`）读取的就是这个清单。页面不会自己去扫描文件夹，所以每次增删照片后都要重新运行一次。

## 公开范围

这个目录里的照片和 `photos.json` 会随仓库一起上传到 GitHub，在 GitHub Pages 上公开可访问。如果以后不想公开某张照片，把文件从这里删除，重新运行 `node tools/build-photo-list.mjs` 生成 `photos.json`，再提交并推送即可。
