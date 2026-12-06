#!/usr/bin/env python3
"""Build deterministic, separate public/private ZIPs from the current clean dist/lock."""
import hashlib, json, os, pathlib, shutil, stat, subprocess, tempfile, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
os.chdir(ROOT)
OUT = ROOT / 'deployment'
OUT.mkdir(exist_ok=True)
if OUT.is_symlink(): raise RuntimeError('Deployment directory must not be a symlink')
for protected in ['mail-config.php', 'runtime']:
    if (OUT / 'private_backend' / protected).exists():
        raise RuntimeError('Refusing to overwrite a configured/private runtime directory')
for name in ['public_html', 'private_backend']:
    path = OUT / name
    if path.is_symlink(): raise RuntimeError('Refusing deployment symlink')
    if path.exists(): shutil.rmtree(path)  # Only these explicitly generated artifact directories.
    path.mkdir(mode=0o755 if name == 'public_html' else 0o700)
public, private = OUT / 'public_html', OUT / 'private_backend'
for path in sorted((ROOT / 'dist').rglob('*')):
    if path.is_symlink(): raise RuntimeError('Source deployment symlink')
    if not path.is_file(): continue
    relative = path.relative_to(ROOT / 'dist')
    if relative.parts[0] == '.vite': continue  # Build manifest is not needed at runtime.
    if any(p in ['server', 'vendor', 'runtime', 'node_modules', '.git', 'tests'] for p in relative.parts) or path.suffix in ['.map', '.tsx', '.ts'] or relative.name.startswith('.env'):
        raise RuntimeError('Unexpected public artifact: ' + str(relative))
    if path.suffix == '.php' and str(relative) != 'api/quote.php': raise RuntimeError('Unexpected public PHP')
    target = public / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(path, target)
stage_parent = ROOT / '.tools/phase6'
stage_parent.mkdir(parents=True, exist_ok=True)
stage = pathlib.Path(tempfile.mkdtemp(prefix='private-package-', dir=stage_parent))
for name in ['composer.json', 'composer.lock', 'mail-config.example.php']:
    shutil.copyfile(ROOT / 'server' / name, stage / name)
shutil.copytree(ROOT / 'server/src', stage / 'src')
env = dict(os.environ, COMPOSER_HOME=str(ROOT / '.tools/composer-home'), COMPOSER_CACHE_DIR=str(ROOT / '.tools/composer-cache'), COMPOSER_DISABLE_NETWORK='1')
log = ROOT / '.tools/phase6/composer-package.log'
log.parent.mkdir(parents=True, exist_ok=True)
base = ['php', str(ROOT / '.tools/composer.phar')]
with log.open('w') as stream:
    subprocess.run(base + ['install', '--working-dir=' + str(stage), '--no-dev', '--prefer-dist', '--no-interaction', '--no-scripts', '--no-plugins', '--optimize-autoloader'], env=env, stdout=stream, stderr=subprocess.STDOUT, check=True)
    # PHPMailer runtime source and notices only; no OAuth web utility/translations/docs.
    package = stage / 'vendor/phpmailer/phpmailer'
    for child in package.iterdir():
        if child.name in ['src', 'LICENSE', 'VERSION', 'composer.json']: continue
        if child.is_dir(): shutil.rmtree(child)
        else: child.unlink()
    subprocess.run(base + ['dump-autoload', '--working-dir=' + str(stage), '--no-dev', '--optimize', '--no-interaction', '--no-scripts', '--no-plugins'], env=env, stdout=stream, stderr=subprocess.STDOUT, check=True)
# Copy the completed runtime tree into the delivery location only after Composer
# finishes, avoiding archive-extraction metadata in the final expanded package.
shutil.copytree(stage, private, dirs_exist_ok=True, copy_function=shutil.copyfile)
shutil.rmtree(stage)
for base_dir, directory_mode, file_mode in [(public, 0o755, 0o644), (private, 0o700, 0o600)]:
    base_dir.chmod(directory_mode)
    for path in base_dir.rglob('*'):
        if path.is_symlink(): raise RuntimeError('Artifact symlink')
        path.chmod(directory_mode if path.is_dir() else file_mode)
for name in ['INSTALLATION.md', 'ROLLBACK.md']:
    shutil.copyfile(ROOT / 'scripts/deployment' / name, OUT / name)
manifest = []
for tree in [public, private]:
    for path in sorted(tree.rglob('*')):
        if path.is_file(): manifest.append((path.relative_to(OUT).as_posix(), path))
for tree, filename in [(public, 'passblinds-public.zip'), (private, 'passblinds-private.zip')]:
    with zipfile.ZipFile(OUT / filename, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9, strict_timestamps=True) as archive:
        for path in sorted(tree.rglob('*')):
            if not path.is_file(): continue
            info = zipfile.ZipInfo(path.relative_to(tree).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (stat.S_IFREG | (0o600 if tree == private else 0o644)) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
checksums = [(name, hashlib.sha256(path.read_bytes()).hexdigest()) for name, path in manifest]
for name in ['passblinds-public.zip', 'passblinds-private.zip', 'INSTALLATION.md', 'ROLLBACK.md']:
    checksums.append((name, hashlib.sha256((OUT / name).read_bytes()).hexdigest()))
(OUT / 'checksums.sha256').write_text(''.join(f'{digest}  {name}\n' for name, digest in sorted(checksums)))
summary = {'public': {'files':sum(p.is_file() for p in public.rglob('*')), 'bytes':sum(p.stat().st_size for p in public.rglob('*') if p.is_file())}, 'private': {'files':sum(p.is_file() for p in private.rglob('*')), 'bytes':sum(p.stat().st_size for p in private.rglob('*') if p.is_file())}, 'archives': [{ 'file':name, 'bytes':(OUT/name).stat().st_size, 'sha256':hashlib.sha256((OUT/name).read_bytes()).hexdigest()} for name in ['passblinds-public.zip','passblinds-private.zip']]}
(OUT / 'package-summary.json').write_text(json.dumps(summary, indent=2)+'\n')
print(json.dumps(summary, indent=2))
