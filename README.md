# Photo Atlas

一个可以独立部署的摄影作品集：Astro 网页、原生微信小程序与 FastAPI 基础后端，共用一套照片、相册和随笔数据。

此仓库从空数据库启动。无需连接作者的服务器，也不附带作者的照片、原片、账号或生产配置。

## 从 11 月安装的版本直接升级

**[下载 2026.12.08 升级包](https://github.com/Jarvis-Yan/photo-atlas/releases/download/v2026.12.08/photo-atlas-upgrade-2026.12.08.zip)** · [发行说明与 SHA-256 校验文件](https://github.com/Jarvis-Yan/photo-atlas/releases/tag/v2026.12.08)

11 月期间公开仓库的最新提交为 `44732f8`。升级包支持从该版本下载的完整源码 ZIP，以及从该提交到本次发布之间的标准 Git 安装。包内含 Git 更新记录和已构建的网页，使用本机 Git 和 Python 即可离线升级。本次沿用原数据库结构和 Python 依赖。

1. 将升级包解压在**旧站目录之外**。用实际安装目录替换下方的 `/path/to/photo-atlas`。可先在服务运行时执行检查。
2. 检查通过后，停止 API 和 worker，备份原安装目录（含 `.env`）以及外置的数据库、照片目录，保留原有启动配置。
3. 在**解压后的升级包目录**执行以下命令。第一行仅检查，第二行安装。Windows 可将 `python3` 替换为 `py -3`，并填写带引号的实际目录。

```sh
python3 upgrade.py --check "/path/to/photo-atlas"
python3 upgrade.py "/path/to/photo-atlas"
```

按原方式启动 API 与 worker。打开 `/ready`、首页和 `/admin/`，检查原照片、相册与管理员登录。升级保留原配置、媒体、账号和小程序 AppID，原编译网页留在脚本打印的目录。源码 ZIP 安装会转成 Git 工作目录，方便以后更新。需要回退时，停止两个进程，从维护前备份恢复原程序、配置及配套数据，再启动。

**有前端定制的站点**（例如改过模板、使用 `PUBLIC_API_BASE`、自定义构建参数或外部 `PA_FRONTEND_ROOT`）请走源码升级。在自己的 Git 分支合并标签 `v2026.12.08`，保留本地改动后执行 `npm --prefix frontend ci` 和 `npm --prefix frontend run build`，再将产物部署到原静态目录。ZIP 用户可在备份副本中将定制移植到该标签源码。小程序若要更新客户端，仍需用自己的 AppID 在微信开发者工具上传。

## 在线演示与界面预览

**[访问实际摄影网站 ↗](https://pixelcore.top/)** · [开源版安装指南](#本地快速开始)

首页和作品动图于 **2026-10-20** 录自当时的公开网站，展示与本仓库同步的环形画廊、翻转卡片和毛玻璃交互；后台动图录自独立本地开源版，使用程序生成的几何插画。网站可能包含基础开源版之外的私有管理功能。

公开网站里的摄影作品与品牌仅用于效果展示，**不随代码采用 MIT 授权**；部署时请使用自己的照片和站点名称。

### 历史界面预览 · 环形每日精选画廊

10 月版按日展示精选作品，以 WebGL 环形画廊呈现，支持拖动和左右切换，保持图片原始比例；WebGL 不可用时回退到普通轮播。

![2026 年 10 月环形每日精选画廊动图](docs/assets/home.gif)

[查看首页静态截图](docs/assets/home.png)

### 翻转卡片与大图浏览

点击或横向拖动作品卡片翻看说明，从背面打开大图、切换相邻作品，并保存带水印的公开图片。

![翻转卡片与大图浏览动图](docs/assets/viewer.gif)

[查看大图界面静态截图](docs/assets/viewer.png)

### 网页管理后台

在媒体库中浏览作品，打开编辑器查看标题、分类、标签与发布状态，再切换到相册管理。

![Photo Atlas 媒体库、编辑器和相册管理动图](docs/assets/studio.gif)

[查看管理后台静态截图](docs/assets/studio.png)

## 功能

- 首页旅行照片墙使用本站已发布的精选照片。手机上单指上滑推进、下滑拉远，横滑平移，也可以双指缩放。点照片聚焦，再点翻面。聚焦时背景继续飞行，点空白处时，镜头沿点击方向向前穿过照片，将这处空白带到中央后继续漫游。

- 环形每日精选、保留原比例的作品墙、可拖动翻转卡片、毛玻璃按钮、题材筛选、搜索与大图预览。公开网页固定使用深色，首页照片墙采用炭黑底色，手机顶栏保留一行导航。
- 可拖动浏览的相册、图文随笔，以及带时光瓶的摄影足迹地图。慢拖照片可逐张查看，快速滑动松手后减速停靠，翻面可读拍摄信息。
- 网页管理后台：分块续传、图片处理、手动分类、地点与日期编辑、相似图片确认、发布与回收站。
- 生成 WebP 展示图和带水印 JPEG 下载；上传原文件仅管理员可以下载。
- 微信小程序：浏览作品、相册、足迹、随笔、分享和保存公开图片。
- SQLite 数据库与单独的图片处理 worker，不需要 Redis、MySQL 或 GPU。

基础版不包含 AI 分类服务、私人 RAW 备份及关联库、社交发布工作台、主备容灾或作者的部署脚本。上传支持 JPEG、PNG、WebP、TIFF，以及当前 libvips 构建可解码的 HEIC/HEIF；相机 RAW 不在此版本范围内。

## 仓库结构

```text
frontend/       Astro + TypeScript 网页及管理后台
miniprogram/    原生微信小程序，共用公开 API
backend/        FastAPI、SQLite、迁移及图片 worker
scripts/        本地配置、启动、演示和发布检查
deploy/         通用 HTTPS 反向代理示例
docs/           配置、部署、接口和授权说明
```

## 本地快速开始

需要 **Node.js 24 LTS**（最低 22.12）和 **Python 3.12**。以下命令从仓库根目录执行，适用于 macOS/Linux；Windows 请使用对应的 `.venv\Scripts\python.exe`。

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.venv/bin/python scripts/setup.py
```

`setup.py` 会创建仅本机可读的 `.env` 并生成随机管理员密码，不覆盖已有配置。打开 `.env` 查看 `PA_ADMIN_USER` 和 `PA_ADMIN_PASSWORD`。默认使用 `http://127.0.0.1:18770`，内容保存在本仓库 `data/`，均已加入 Git 忽略规则。

在两个终端分别启动：

```sh
# 终端 1：网页和 API，同一个端口
.venv/bin/python scripts/run.py web
```

```sh
# 终端 2：处理上传的图片
.venv/bin/python scripts/run.py worker
```

访问 [作品集](http://127.0.0.1:18770/) 和 [管理后台](http://127.0.0.1:18770/admin/)。以 `.env` 中的账号登录。首次启动自动建表和创建管理员；新照片默认未发布，等待处理完成后编辑并发布。

本地 HTTP 需要 `PA_SECURE_COOKIE=false`；正式 HTTPS 部署使用 `true`。浏览器地址应与 `PA_PUBLIC_ORIGIN` 完全一致，包含主机名和端口，否则写请求可能被来源校验拦截。

### 可选演示内容

```sh
.venv/bin/python scripts/demo.py
```

只向空的本地 `data/` 数据库写入 4 张程序生成的几何插画、1 个相册和 1 篇随笔。已有内容时拒绝写入。这些插画只是排版示例，不是摄影作品。生成脚本属于 MIT 代码；仓库不提交原始演示图或演示数据库，仅在 `docs/assets/` 保留用于 README 的界面录屏与截图。

如果 `pyvips` 安装或解码失败，请参阅 [安装与配置](docs/configuration.md)。

## 微信小程序

1. 先按上文启动后端。
2. 微信开发者工具导入 `miniprogram/`。仓库默认 `touristappid`、`urlCheck=false`，仅用于本地模拟器。
3. `miniprogram/config.js` 默认读取 `http://127.0.0.1:18770`；如果修改本地端口，请一并修改此配置。
4. 真机及发布版本填写自己的 AppID 和 HTTPS API 域名，配置 `request` / `downloadFile` 域名并开启域名校验。

游客模式能否访问具体功能取决于当前微信开发者工具及平台要求，不保证能直接真机预览或上传。注册、备案、类目、隐私配置及审核由部署者自行完成。详见 [小程序说明](miniprogram/README.md)。

管理功能统一放在网页版，小程序只调用公开接口，不嵌入管理员密码或服务密钥。

## 配置和部署

- [环境变量、图片格式与存储](docs/configuration.md)
- [HTTPS 部署、备份与升级](docs/deployment.md)
- [两端接口和发布约定](docs/api.md)
- [第三方数据与素材授权](THIRD_PARTY_NOTICES.md)

网页构建后由 FastAPI 同源提供静态文件和 `/api`，不需要另起 Astro 服务器。正式环境在前面配置 HTTPS 反向代理，并分别运行 API 和 worker。小程序与网页可独立发布，修改公开 API 时应保持兼容。

## 检查

```sh
.venv/bin/python -m pip install -r backend/requirements-dev.txt
PYTHONPATH=backend .venv/bin/python -m pytest backend/tests -q
npm --prefix frontend run check
npm --prefix frontend test
npm --prefix frontend run build
node --test miniprogram/tests/*.test.js
node miniprogram/scripts/validate.js
.venv/bin/python scripts/check_release.py
```

测试使用临时数据库与合成图片，不访问作者的站点。`backend/requirements-dev.lock` 保存本次 Python 3.12 验证时的精确依赖版本，需复现时可用它替代 requirements-dev.txt 安装。发布检查是本地文件及常见敏感信息扫描，不能替代人工审查。请勿将 `.env`、`data/`、密钥或个人素材强制加入 Git。

## 授权

项目自有代码使用 [MIT License](LICENSE)，允许修改、分发及商用，并要求保留版权和许可声明。

环形画廊、翻转卡片、瀑布流和毛玻璃组件的 React Bits 改编实现保留 **MIT + Commons Clause** 原许可，包含组件本身再分发的限制，**不属于根目录 MIT 的授权范围**。完整条款见 [上游许可证](third_party/react-bits/LICENSE.md) 和 [第三方说明](THIRD_PARTY_NOTICES.md)。

`backend/app/data/cities15000.json.gz` 为转换后的 GeoNames 地名数据，单独适用 **CC BY 4.0**，并非 MIT；地图服务及依赖保持各自授权和署名，见 [第三方说明](THIRD_PARTY_NOTICES.md)。你的摄影作品、人物肖像和站点内容由你自行授权，代码开源不代表这些内容自动开放。
