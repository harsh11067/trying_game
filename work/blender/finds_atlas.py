# the water mill's eighteen materials on one sheet (6 x 3 tiles). usage: python3 -I finds_atlas.py <mill folder> <out folder>
import sys,json; from PIL import Image
S,O=sys.argv[1:3]; N=512; C,R=6,3; J=json.load(open(S+'/scene.gltf')); src=lambda t: J['images'][J['textures'][t['index']]['source']]['uri']
for kind,mode in (('baseColor','RGB'),('normal','RGB'),('metallicRoughness','RGB')):
    W=Image.new('RGB',(C*N,R*N),(128,128,255) if kind=='normal' else (255,220,0))
    for i in range(18):
        m=J['materials'][i]; p=m['pbrMetallicRoughness']; q={'baseColor':p.get('baseColorTexture'),'normal':m.get('normalTexture'),'metallicRoughness':p.get('metallicRoughnessTexture')}[kind]
        if not q: print('none',i,kind); continue
        t=Image.open(S+'/'+src(q)).convert('RGB')
        W.paste(t.resize((N,N),Image.LANCZOS),((i%C)*N,(i//C)*N))
    W.save(f'{O}/mill_{kind}.png')
