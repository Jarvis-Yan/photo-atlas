"""Compress JSON collections without buffering photo or download streams."""
from starlette.middleware.gzip import GZipMiddleware


class AdminListCompression:
    paths = frozenset(('/api/admin/photos', '/api/admin/albums', '/api/admin/posts',
                       '/api/admin/raw/links', '/api/admin/raw/files',
                       '/api/public/footprints', '/api/public/site', '/api/public/catalog'))

    def __init__(self, app):
        self.app = app
        self.compressed = GZipMiddleware(app, minimum_size=1000, compresslevel=4)

    async def __call__(self, scope, receive, send):
        path = scope.get('path', '')
        album_detail = path.startswith('/api/public/albums/') and path.count('/') == 4
        target = self.compressed if (scope['type'] == 'http' and
                    scope.get('method') == 'GET' and (path in self.paths or album_detail)) else self.app
        await target(scope, receive, send)
