"""Crea dist/planillas-turnos.html: la aplicación entera en un solo archivo, para usarla sin internet
(abrir con doble clic, copiar a un USB, enviar por correo...).

Uso:  python3 tools/build_single.py
      python3 tools/build_single.py --data copia.json --out mi-cuadrante.html
        (con --data el archivo arranca ya con esos datos si el navegador no tiene ninguno guardado;
         ese archivo lleva nombres de la plantilla: no lo subas al repositorio)
"""
import argparse, json, os, re

ap = argparse.ArgumentParser()
ap.add_argument('--data')
ap.add_argument('--out')
args = ap.parse_args()

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()

html = read('index.html')

# Quitar lo que solo tiene sentido en la versión web (manifest, iconos, service worker)
html = re.sub(r'\s*<!-- web-only -->.*?<!-- /web-only -->', '', html, flags=re.S)

def inline_css(m):
    return '<style data-src="' + m.group(1) + '">\n' + read(m.group(1)) + '\n</style>'

def inline_js(m):
    code = read(m.group(1)).replace('</script', '<\\/script')
    return '<script data-src="' + m.group(1) + '">\n' + code + '\n</script>'

html = re.sub(r'<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?">', inline_css, html)
html = re.sub(r'<script src="([^"?]+)(?:\?[^"]*)?"></script>', inline_js, html)

if args.data:
    import time, random
    data = json.load(open(args.data, encoding='utf-8'))
    data['exportedAt'] = int(time.time() * 1000)
    data['exportId'] = f"{data['exportedAt']}-{random.randrange(1 << 30):x}"
    blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    html = html.replace('<script data-src=', '<script id="preloaded">\nwindow.PRELOADED_STATE = ' + blob + ';\n</script>\n<script data-src=', 1)

os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
out = args.out or os.path.join(ROOT, 'dist', 'planillas-turnos.html')
open(out, 'w', encoding='utf-8').write(html)
print(f'{out}: {len(html) / 1024:.0f} KB')
