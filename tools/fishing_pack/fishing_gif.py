import json
import numpy as np
from PIL import Image, ImageDraw
meta=json.load(open('fishing_out/fishing.json'))
CW,CH=meta['cell']; SC=3
dirs=['SE','S','E','N']
tl=meta['default_timeline']; fr=meta['frames']
def scene(d):
    bg=Image.new('RGBA',(CW,CH),(74,110,62,255))
    dr=ImageDraw.Draw(bg)
    wx,wy=meta['bobber_on_water'][d]
    dr.ellipse([wx-46,wy-16,wx+46,wy+16],fill=(48,96,140,255),outline=(120,150,96,255))
    dr.ellipse([wx-38,wy-11,wx+38,wy+11],fill=(56,108,152,255))
    return bg
bgs={d:scene(d) for d in dirs}
sheets={d:Image.open(f'fishing_out/npc_wojownik_piwo_{d}_fishing.png') for d in dirs}
frames=[];durs=[]
for i in tl:
    c=Image.new('RGBA',(CW*len(dirs),CH))
    for k,d in enumerate(dirs):
        p=bgs[d].copy(); p.alpha_composite(sheets[d].crop((i*CW,0,i*CW+CW,CH))); c.paste(p,(k*CW,0))
    frames.append(c.resize((c.width*SC,c.height*SC),Image.NEAREST).convert('RGB').quantize(colors=255,dither=Image.Dither.NONE))
    durs.append(int(round(fr[i]['s']*1000)))
frames[0].save('fishing_out/podglad_lowienie_6s_x3.gif',save_all=True,append_images=frames[1:],duration=durs,loop=0)
print(sum(durs),'ms')
# key frames sheet
sel=[1,4,7,11,14,15,17]
sh=Image.new('RGBA',(CW*len(sel),CH))
for k,i in enumerate(sel):
    p=bgs['SE'].copy(); p.alpha_composite(sheets['SE'].crop((i*CW,0,i*CW+CW,CH))); sh.paste(p,(k*CW,0))
sh.resize((sh.width*2,sh.height*2),Image.NEAREST).save('fishing_out/podglad_lowienie_klatki.png')
