import sys
mode=sys.argv[1]  # artifact | gh | test
js='\n'.join(open(f).read() for f in ['engine.js','models.js','decks.js','app.js'])
s=open('shell.html').read()
if mode=='artifact':
    U={'%THREE%':'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','%ORBIT%':'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js','%GIFENC%':'https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js','%PPTX%':'https://cdnjs.cloudflare.com/ajax/libs/pptxgenjs/3.12.0/pptxgen.bundle.js'}
    out='dist/artifact/index.html'
else:
    U={'%THREE%':'lib/three.min.js','%ORBIT%':'lib/OrbitControls.js','%GIFENC%':'./lib/gifenc.esm.js','%PPTX%':'lib/pptxgen.bundle.js'}
    s=s.replace('<!--PWA-->','<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icons/icon-192.png"><link rel="apple-touch-icon" href="icons/icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="CardioPasos">')
    out='dist/gh/index.html'
s=s.replace('%JS%',js.replace('</script','<\\/script'))
for k,v in U.items(): s=s.replace(k,v)
import os; os.makedirs(os.path.dirname(out),exist_ok=True); open(out,'w').write(s); print(out,len(s))
