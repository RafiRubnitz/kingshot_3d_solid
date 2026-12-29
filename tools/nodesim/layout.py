# Lays out the page that screen.mjs saved and writes a PNG. Not meant to be run by hand.
import sys, re, io
html, css, base, out, W, H, tall = sys.argv[1:8]; W, H, tall = int(W), int(H), int(tall)
from weasyprint import HTML, CSS
import pypdfium2 as pdfium
s = open(css, encoding='utf8').read()
def media(s):                                    # keep the phone-width blocks that apply, drop the others
    o, i = '', 0
    while True:
        m = re.compile(r'@media[^{]*\{').search(s, i)
        if not m: return o + s[i:]
        d, j = 1, m.end()
        while d: d += {'{': 1, '}': -1}.get(s[j], 0); j += 1
        w = re.search(r'max-width:\s*(\d+)', m.group()); o += s[i:m.start()] + (s[m.end():j-1] if w and W <= int(w.group(1)) else ''); i = j
s = media(s)
s = re.sub(r'\binset:\s*([^;}\s]+)\s*(?=[;}])', r'top:\1;right:\1;bottom:\1;left:\1', s)
s = s.replace("url('../assets", "url('" + 'file://' + base + "assets").replace('100vh', f'{H}px').replace('100vw', f'{W}px')
s = re.sub(r'([\d.]+)vh', lambda m: f'{float(m[1])*H/100}px', s); s = re.sub(r'([\d.]+)vw', lambda m: f'{float(m[1])*W/100}px', s)
s += f'@page{{size:{W}px {H+tall}px;margin:0}} html,body{{width:{W}px;height:{H+tall}px;margin:0;overflow:hidden}} #game-wrap{{position:absolute;left:0;top:0;width:{W}px;height:{H+tall}px}} button{{appearance:none}} *{{font-family:"Liberation Sans",sans-serif !important}}'
s += '.hud-col.end{direction:ltr;align-items:flex-start}.hud-col.end>*{direction:rtl}button{line-height:1.2 !important;height:auto}.primary-btn,.secondary-btn{display:block}.ke-name button{height:30px;width:60px}.ke-name div{white-space:nowrap}.hud-col.end .hud-group{justify-content:flex-start}'
if tall: s += '.card{max-height:none !important}'
pdf = HTML(filename=html, base_url='file://' + base).write_pdf(stylesheets=[CSS(string=s, base_url='file://' + base)])
page = pdfium.PdfDocument(pdf)[0]; page.render(scale=2 * 96 / 72).to_pil().convert('RGB').save(out)
