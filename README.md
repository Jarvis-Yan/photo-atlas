# Photo Atlas

Photo Atlas 是一个可自行部署的摄影作品集。访客可以在深色照片墙中漫游，沿地图和时间线回看旅程，也可以翻阅相册与随笔。摄影者在网页后台上传和发布作品，网站与微信小程序共用同一套内容。

[在线演示](https://pixelcore.top/) · [快速开始](#快速开始) · [部署文档](docs/deployment.md) · [版本发布](https://github.com/Jarvis-Yan/photo-atlas/releases)

![Photo Atlas 深色首页，几何示例作品以不同远近悬浮在照片墙上](docs/assets/wall-demo.png)

## 功能

| 页面 | 可以做什么 |
| --- | --- |
| 作品 | 在旅行照片墙中移动视角，点击一张照片聚焦，再次点击翻看说明。手机支持单指拖动和双指缩放。 |
| 足迹 | 按地点筛选作品，用时间刻度定位拍摄日期。拖动时光瓶切换照片，松手后停靠，翻面查看拍摄信息。 |
| 相册 | 按旅行、拍摄项目或专题浏览相册，拖动切换封面，在相册内通过缩略图定位作品。 |
| 随笔与关于 | 发布带照片的文章，展示摄影者的介绍与联系方式。 |
| 管理后台 | 分块上传照片，编辑地点、日期和标签，编排相册，管理作品的发布状态与回收站。后台任务生成展示图和带水印的下载图。 |

| 足迹时光瓶 | 相册选择器 |
| --- | --- |
| ![足迹页的地图、瓶身照片与日期刻度](docs/assets/footprints-demo.png) | ![相册页的分类、封面与缩略图](docs/assets/albums-demo.png) |

截图使用开源版的几何演示作品，足迹页另配示例地点。地图由 OpenFreeMap 和 OpenMapTiles 提供，数据来自 [© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。

## 快速开始

需要 Python 3.12 和 Node.js 24 LTS（最低 22.12）。以下命令适用于 macOS 和 Linux。Windows 可用 `py -3.12` 创建虚拟环境，并用 `.venv\Scripts\python.exe` 执行后续 Python 命令。

```sh
git clone https://github.com/Jarvis-Yan/photo-atlas.git
cd photo-atlas
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.venv/bin/python scripts/setup.py
```

首次配置会在仓库根目录创建 `.env`，其中包含管理员账号和随机密码。在两个终端中分别运行以下命令，并保持两个进程运行。

```sh
# 终端 1：启动网站与 API
.venv/bin/python scripts/run.py web
```

```sh
# 终端 2：处理上传的图片
.venv/bin/python scripts/run.py worker
```

打开[本地后台](http://127.0.0.1:18770/admin/)，使用 `.env` 中的 `PA_ADMIN_USER` 和 `PA_ADMIN_PASSWORD` 登录。上传一张照片，等待处理完成后发布，即可在[本地网站](http://127.0.0.1:18770/)浏览作品。

要先体验界面，可在首次上传前运行 `.venv/bin/python scripts/demo.py`。它会向空的本地数据库写入 4 张几何插画、1 个相册和 1 篇随笔。

## 项目结构

| 目录 | 用途 |
| --- | --- |
| `frontend/` | Astro 与 TypeScript 实现的公开网站和管理后台 |
| `backend/` | FastAPI 接口、SQLite 数据库迁移和图片处理 worker |
| `miniprogram/` | 原生微信小程序，通过公开 API 浏览同一批作品 |
| `scripts/` | 初始化、启动、演示数据和发布检查工具 |
| `deploy/`、`docs/` | Nginx 示例及配置、部署、接口文档 |

## 配置与部署

FastAPI 在同一端口提供编译后的网页和 API。正式部署时，在前面配置 HTTPS 反向代理，将 `PA_PUBLIC_ORIGIN` 设为实际访问地址、`PA_SECURE_COOKIE` 设为 `true`，并分别托管 web 和 worker 进程。默认数据库、原图和展示图位于 `data/`，备份时应一并保存这些数据和 `.env`。[配置项与图片格式](docs/configuration.md) · [部署与备份](docs/deployment.md)

使用微信开发者工具导入 `miniprogram/` 即可在本地模拟器中浏览。真机和发布版本需填写自己的 AppID，在 `miniprogram/config.js` 配置 HTTPS API 地址，并在微信后台登记请求及下载域名。[小程序说明](miniprogram/README.md) · [接口文档](docs/api.md)

## 开发与测试

从仓库根目录运行与 CI 相同的主要检查：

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

## 许可证

项目自有代码采用 [MIT 许可证](LICENSE)。React Bits 改编组件沿用 [MIT + Commons Clause](third_party/react-bits/LICENSE.md)，GeoNames 地名数据采用 CC BY 4.0。依赖、地图和演示素材的具体条款见[第三方授权说明](THIRD_PARTY_NOTICES.md)。

## 从 11 月安装的版本直接升级

2026 年 11 月公开仓库的最新提交是 `44732f8`。升级包支持从该提交下载的完整源码 ZIP，以及从该提交到 `v2026.12.08` 之间的标准 Git 安装。包内含预构建网页，使用 Git 和 Python 即可离线更新，沿用原数据库结构与 Python 依赖。[下载升级包](https://github.com/Jarvis-Yan/photo-atlas/releases/download/v2026.12.08/photo-atlas-upgrade-2026.12.08.zip) · [发行说明与 SHA-256 校验文件](https://github.com/Jarvis-Yan/photo-atlas/releases/tag/v2026.12.08)

1. 将包解压到原站目录之外。进入解压后的文件夹，把下面的路径换成旧站的实际安装目录，先检查兼容性。

   ```sh
   python3 upgrade.py --check "/path/to/photo-atlas"
   ```

2. 检查通过后，停止 web 和 worker。备份原安装目录（含 `.env`）、数据库和照片，包括配置在站点目录以外的数据。然后在同一文件夹执行安装。

   ```sh
   python3 upgrade.py "/path/to/photo-atlas"
   ```

3. 按原方式启动两个进程。打开 `/ready` 检查服务，再用原账号登录 `/admin/`，核对已发布照片和相册。源码 ZIP 安装升级后会成为 Git 工作目录。需要回退时，停服并恢复维护前备份的程序、配置和数据。

使用自定义模板、`PUBLIC_API_BASE`、构建参数或外部 `PA_FRONTEND_ROOT` 的站点，请在自己的分支合并标签 `v2026.12.08`，保留本地改动后执行 `npm --prefix frontend ci` 和 `npm --prefix frontend run build`，再将产物部署到原静态目录。源码 ZIP 用户可在备份副本中将定制移植到该标签。微信小程序客户端仍需通过自己的 AppID 单独发布。
