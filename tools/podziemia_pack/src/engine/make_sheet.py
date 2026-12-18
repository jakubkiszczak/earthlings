import numpy as np
from PIL import Image
F=np.load("frames.npy")
a=F[...,3].max(0)>0
ys,xs=np.where(a); y0,y1,x0,x1=ys.min()-1,ys.max()+2,xs.min()-1,xs.max()+2
F=F[:,y0:y1,x0:x1]; h,w=F.shape[1:3]; pad=8
cw,ch=w+pad*2,h+pad*2
sheet=Image.new("RGBA",(cw*4,ch*2),(0,0,0,0))
import os; os.makedirs("out/frames",exist_ok=True)
names=["S","W","N","E"]
for i,f in enumerate(F):
    im=Image.fromarray(f); r,c=divmod(i,4)
    sheet.paste(im,(c*cw+pad,r*ch+pad),im)
    im.save(f"out/frames/krypta_wieza_{'zamknieta' if r else 'otwarta'}_{c+1}.png")
sheet.save("out/krypta_wieza_spritesheet.png")
bg=Image.new("RGBA",sheet.size,(75,85,102,255)); bg.alpha_composite(sheet)
bg.resize((sheet.width*3,sheet.height*3),Image.NEAREST).save("out/krypta_wieza_podglad_x3.png")
print(w,h,sheet.size)
