import numpy as np, json, zipfile
from PIL import Image
S=np.load('out/strips.npy'); D=['S','SE','E','NE','N','NW','W','SW']; BG=(66,98,62,255)
im=Image.new('RGBA',(82*8,93),BG)
for i in range(8): im.alpha_composite(Image.fromarray(S[i][:,0:82]),(i*82,0))
im.resize((im.width*2,im.height*2),Image.NEAREST).save('out/podglad_minotaur_8_kierunkow_x2.png')
im=Image.new('RGBA',(1230,93*8),BG)
for i in range(8): im.alpha_composite(Image.fromarray(S[i]),(0,i*93))
im.save('out/podglad_minotaur_wszystkie_klatki.png')
p=Image.new('RGBA',(54*3,62),BG)
for j,i in enumerate([0,1,7]): p.alpha_composite(Image.fromarray(S[i][:,0:82]).crop((14,8,68,70)),(j*54,0))
p.resize((p.width*6,p.height*6),Image.NEAREST).save('out/podglad_minotaur_twarz_x6.png')
anim={"idle":[0,1],"walk":[2,3,4,5],"attack":[6,7],"sit":[8,9],"power_strike":[10,11,12,13],"death":[14]}
seq=[0,0,1,1]*2+[2,3,4,5]*4+[6,6,7,7,7]*2+[8,8,9,9]*2+[10,10,11,11,12,12,12,13,13]+[14]*6
fr=[]
for k in seq:
    im=Image.new('RGBA',(82*8,93),BG)
    for i in range(8): im.alpha_composite(Image.fromarray(S[i][:,k*82:(k+1)*82]),(i*82,0))
    fr.append(im.convert('RGB').resize((82*8*2,93*2),Image.NEAREST))
fr[0].save('out/minotaur_animacje_x2.gif',save_all=True,append_images=fr[1:],duration=150,loop=0)
meta={"cell":[82,93],"feet_anchor":[41,82],"frames":15,"animations":anim,"directions":D,
 "files":"hero_minotaur_{dir}.png (15 frames side by side, equipment baked in)",
 "hero":{"minotaur":"minotaur hero: dark brown fur, bull hump with a shaggy black mane, angry human-like eyes (white sclera, blood-red iris) under a heavy frowning brow, snarling mouth with fangs, dark nose pad, long ivory horns with dark tips and gold rings, claw scars across the chest, leather harness, spiked steel pauldron on the right shoulder, studded bracers, belt with a skull buckle, red loincloth, dark hooves, tail with tuft; two-handed double-bladed battle axe with a top spike"},
 "note":"same frame order and directions as the NPC/hero sheets; cell 82x93 like the NPCs because horns and the axe stick out of the 42x63 body cell; feet at (41,82). Idle stance is hunched with the head lowered. attack and power_strike are two-handed axe swings; power_strike: 10 wind-up, 11 leap, 12 ground slam with dust, 13 recover. death (14) lies centred slightly behind the feet anchor."}
json.dump(meta,open('out/hero_minotaur.json','w'),indent=1,ensure_ascii=False)
with zipfile.ZipFile('out/hero_minotaur.zip','w') as z:
    for d in D: z.write(f'out/hero_minotaur_{d}.png',f'hero_minotaur_{d}.png')
    z.write('out/hero_minotaur.json','hero_minotaur.json')
