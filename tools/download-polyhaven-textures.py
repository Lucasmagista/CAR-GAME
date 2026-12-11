"""Download the CC0 1K JPG maps used by the 3D stage, with API MD5 checks."""
import hashlib
import json
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'web' / 'public' / 'assets' / 'polyhaven'
IDS = (
    'asphalt_01', 'gravel_ground_01', 'terrain_red_01', 'sand_01',
    'snow_01', 'brown_mud_02', 'cobblestone_01', 'wooden_planks',
    'leafy_grass', 'withered_grass',
)
DEST.mkdir(parents=True, exist_ok=True)
manifest = {}
for asset_id in IDS:
    response = requests.get(f'https://api.polyhaven.com/files/{asset_id}', timeout=30)
    response.raise_for_status()
    info = response.json()
    manifest[asset_id] = {}
    for kind, key in (('diff', 'Diffuse'), ('normal', 'nor_gl')):
        item = info[key]['1k']['jpg']
        target = DEST / f'{asset_id}_{kind}.jpg'
        if not target.is_file() or hashlib.md5(target.read_bytes()).hexdigest() != item['md5']:
            response = requests.get(item['url'], timeout=60)
            response.raise_for_status()
            data = response.content
            if hashlib.md5(data).hexdigest() != item['md5']:
                raise ValueError(f'Checksum mismatch: {asset_id} {kind}')
            target.write_bytes(data)
        manifest[asset_id][kind] = {'file': target.name, 'md5': item['md5'], 'source': item['url']}
        print(f'{target.relative_to(ROOT)}: {target.stat().st_size} bytes')
(DEST / 'SOURCES.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
