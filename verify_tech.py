import os
import re

files = ['index.html', 'style.css', 'app.js', 'worker.js', 'manifest.json', 'service-worker.js']
base = 'C:/Users/Admin/.gemini/antigravity/scratch/astraresq'

for f in files:
    p = os.path.join(base, f)
    assert os.path.exists(p), f'Missing {f}'
    sz = os.path.getsize(p)
    print(f'File {f}: {sz} bytes - OK')

# Verify NO forbidden libraries in index.html, app.js, worker.js
forbidden = ['react', 'angular', 'vue', 'chart.js', 'd3', 'dexie', 'workbox']
for f in ['index.html', 'app.js', 'worker.js', 'service-worker.js']:
    content = open(os.path.join(base, f), 'r', encoding='utf-8').read().lower()
    for forb in forbidden:
        if f"/{forb}" in content or f'"{forb}"' in content or f"'{forb}'" in content or f"<{forb}" in content or f"{forb}.min.js" in content or f"{forb}.js" in content:
            raise AssertionError(f'Forbidden library {forb} detected in {f}')

print('ALL checks passed: Zero forbidden libraries, pure HTML5/JS native implementation!')
