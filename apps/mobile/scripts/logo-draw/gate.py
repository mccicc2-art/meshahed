# 🆕 T969 — **لوحةُ «العبور»** لخروج أنميشن الفتح (خالد ١٢ ديسمبر «A»، مثلُ دخول X): الشعارُ بابٌ تنكشف الشاشةُ من حلقته.
#   loopz-gate.png       حبرُ الشعار أبيض، وما حوله أسود (#050505 لونُ الستار)، وثقبا الحلقتين شفّافان — ١٠٢٤×١٠٢٤
#   loopz-gate-dark.png  اللوحةُ نفسُها بحبرٍ أسود — تُبهَت فوقها فيخفت الحبرُ إلى السواد وهي تكبر (لا ومضةَ بياضٍ تملأ الشاشة)
# الثقبُ = الشفّافُ الذي لا يتّصل بحافّة اللوحة بعد سدِّ الفاصلين الرفيعين عند التقاطع (إغلاقٌ مورفولوجيّ): الفاصلان يصلان
# الحلقتين بالخارج في الشعار نفسِه. ويطبع مركزَ الثقب الأيمن (نسبةً إلى اللوحة) — الثابتَ `HOLE` في `Opening.tsx`.
import numpy as np
from PIL import Image
from scipy import ndimage
xl=np.array(Image.open('../../assets/loopz-mark-xl.png').convert('RGBA'))[...,3].astype(np.float32)/255
lab,k=ndimage.label(~ndimage.binary_closing(xl>=0.5,iterations=8))
edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))
ids=[i for i in range(1,k+1) if i not in edge]
assert len(ids)==2, 'ثقبان: الحلقتان'
holes=np.isin(lab,ids)
cy,cx=max((ndimage.center_of_mass(lab==i) for i in ids),key=lambda c:c[1])
for name,inkc in (('loopz-gate',255.0),('loopz-gate-dark',5.0)):
    rgb=5+(inkc-5)*xl
    a=np.where(holes,xl,1.0)            # داخلَ الثقب: حافّةُ الحبر وحدَها (بنعومتها)، والباقي معتم
    rgb=np.where(holes,inkc,rgb)
    img=np.dstack([rgb,rgb,rgb,a*255]).round().clip(0,255).astype(np.uint8)
    Image.fromarray(img,'RGBA').save(f'../../assets/{name}.png',optimize=True)
print('right hole centre (fraction of the canvas): x=%.4f y=%.4f'%(cx/xl.shape[1],cy/xl.shape[0]))
