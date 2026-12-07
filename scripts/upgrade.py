"""Install the packaged release into a stopped, standard Photo Atlas installation."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

BASE = '44732f8849344eaac4f435609f2cf7812215c766'
TAG = 'v2026.12.08'
ORIGIN = 'https://github.com/Jarvis-Yan/photo-atlas.git'


def git(*args, cwd, check=True):
    return subprocess.run(['git', *args], cwd=cwd, text=True, capture_output=True, check=check)


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def install(site, package, check_only, temp):
    bundle = package / 'update.bundle'
    dist = site / 'frontend/dist'
    require((site / 'scripts/run.py').is_file() and (site / 'backend/migrations/001_initial.sql').is_file(),
            '请选择 Photo Atlas 安装根目录。')
    require(not dist.is_symlink(), '自定义 dist 链接请按 README 从源码升级。')
    require((package / 'dist/index.html').is_file() and bundle.is_file(), '请先完整解压升级包。')
    hashes = json.loads((package / 'dist-sha256.json').read_text(encoding='utf-8'))
    def matches(directory):
        return all((directory / name).is_file() and
                   hashlib.sha256((directory / name).read_bytes()).hexdigest() == expected
                   for name, expected in hashes.items())

    files = {p.relative_to(package / 'dist').as_posix() for p in (package / 'dist').rglob('*') if p.is_file()}
    require(files == set(hashes) and matches(package / 'dist'), '网页文件校验失败，请重新解压完整升级包。')
    mirror = temp / 'source'
    git('clone', '--quiet', '--no-checkout', str(bundle), str(mirror), cwd=temp)
    target = git('rev-parse', TAG + '^{commit}', cwd=mirror).stdout.strip()
    managed = (site / '.git').exists()
    old = git('rev-parse', 'HEAD', cwd=site).stdout.strip() if managed else BASE
    for earlier, later in ((BASE, old), (old, target)):
        require(git('merge-base', '--is-ancestor', earlier, later, cwd=mirror, check=False).returncode == 0,
                '此安装有独立提交或版本不在升级范围，请按 README 合并源码。')
    opts = ['--git-dir=' + str(mirror / '.git'), '--work-tree=' + str(site)]
    git('update-ref', 'HEAD', old, cwd=mirror)
    git(*opts, 'read-tree', old, cwd=site)
    git(*opts, 'update-index', '-q', '--refresh', cwd=site, check=False)
    edits = git(*opts, 'diff', '--name-only', old, '--', 'frontend', cwd=site).stdout
    extra = git(*opts, 'ls-files', '--others', '--exclude-standard', '--', 'frontend', cwd=site).stdout
    require(not (edits or extra or list((site / 'frontend').glob('.env*')) or os.getenv('PUBLIC_API_BASE')),
            '检测到自定义前端，请按 README 合并源码并构建，以保留定制。\n' + edits + extra)
    if managed:
        require(git('diff', '--cached', '--quiet', cwd=site, check=False).returncode == 0,
                '当前有已暂存的更改，请先保存并处理。')
    else:
        missing = git(*opts, 'ls-files', '--deleted', cwd=site).stdout
        require(not missing, '旧版文件不完整，请检查安装目录。\n' + missing)
    git(*opts, 'read-tree', '-n', '-u', '-m', old, target, cwd=site)
    print(f'检查通过 {old[:7]} → {TAG}', flush=True)
    if check_only:
        return
    if managed and old == target and matches(dist):
        print('已安装此版本。')
        return

    # Stage the finished site before updating source. Keep old hashed assets
    # available to visitors who already opened a page before the restart.
    with tempfile.TemporaryDirectory(prefix='.upgrade-', dir=dist.parent) as staging:
        stage = Path(staging) / 'dist'
        shutil.copytree(package / 'dist', stage)
        for asset in (dist / '_astro').glob('*'):
            dest = stage / '_astro' / asset.name
            if asset.is_file() and not dest.exists():
                shutil.copy2(asset, dest)
        if not managed:
            git('remote', 'set-url', 'origin', ORIGIN, cwd=mirror)
            # Move only Git metadata. The index already describes the old ZIP.
            with tempfile.TemporaryDirectory(prefix='.upgrade-git-', dir=site) as local:
                metadata = Path(local) / 'metadata'
                shutil.copytree(mirror / '.git', metadata)
                metadata.rename(site / '.git')
        else:
            git('fetch', '--no-tags', str(bundle), 'tag', TAG, cwd=site)
        git('merge', '--ff-only', '--no-overwrite-ignore', target, cwd=site)
        backup = None
        if dist.exists():
            backup = Path(tempfile.mkdtemp(prefix='.previous-web-', dir=dist.parent)) / 'dist'
            dist.rename(backup)
        try:
            stage.rename(dist)
        except OSError:
            if backup:
                backup.rename(dist)
            raise
        if backup:
            print('旧网页已保留在', backup)
        print('升级完成。请按原方式启动 API 和 worker。')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site', type=Path, help='原安装根目录')
    parser.add_argument('--check', action='store_true', help='仅检查兼容性')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        install(args.site.resolve(), Path(__file__).resolve().parent, args.check, Path(temp))


if __name__ == '__main__':
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.stderr.strip() or str(error))
