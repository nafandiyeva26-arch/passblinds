"""Auditable image conversion recipe (cwebp 1.6.0).

Production builds consume the checked-in WebP files; no imaging tool is needed.
To reproduce conversion, restore original inputs from version control in an
isolated checkout first. Hashes, dimensions, variants and quality measurements
are recorded in asset-manifest.json. Never overwrite an original JPEG fallback.
"""
from pathlib import Path
import hashlib
import json
import subprocess

assets = json.loads(Path('scripts/asset-manifest.json').read_text())
for asset in assets:
    source = Path(asset['path'])
    if not source.is_file() or hashlib.sha256(source.read_bytes()).hexdigest() != asset['hash']:
        raise SystemExit(f'Restore the verified original before conversion: {source}')
for asset in assets:
    for variant in asset['variants']:
        if variant['file'] == asset['path']:
            continue
        args = ['cwebp', '-quiet', '-m', '6']
        args += ['-lossless', '-exact'] if asset['lossless'] else ['-q', '92', '-alpha_q', '100', '-sharp_yuv']
        if variant['width'] != asset['width']:
            args += ['-resize', str(variant['width']), '0']
        Path(variant['file']).parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(args + [asset['path'], '-o', variant['file']], check=True)
