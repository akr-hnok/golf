# Helps you see a real course before it is built: the aerial photo with a grid in the course's own metres, and the height lines off the map.
# Run it in the work folder where course.py has fetched the course. <course> is a folder beside this file with config.py. How to use it: docs/new-course.md.
#   python look.py <course> photo <x0> <y0> <x1> <y1> [pixels per metre]   writes photo.png and, without the drawing, photo-raw.png
#   python look.py <course> lines      writes lines.png, with a number at every height line, and lines.txt, with a guess at how high each one is
#   python look.py <course> heights    writes contours.csv here, from lines.txt when you have corrected it
import sys,os,io,math,concurrent.futures as cf,xml.etree.ElementTree as E,numpy as np,requests
from PIL import Image,ImageDraw
HERE=os.path.dirname(os.path.abspath(__file__));exec(open(f'{HERE}/{sys.argv[1]}/config.py').read())
kx=111320*math.cos(math.radians(LA));ky=111250;MAP='https://minkarta.lantmateriet.se/map/'
def get(u,**q):
    r=requests.get(MAP+u,params=q,headers={'User-Agent':'golf-course-survey/1.0'},timeout=50);r.raise_for_status()
    if 'image' not in r.headers.get('content-type',''):sys.exit('no picture: '+r.text[:300])
    return Image.open(io.BytesIO(r.content)).convert('RGB')
def photo(x0,y0,x1,y1,s=2):
    w,h=round((x1-x0)*s),round((y1-y0)*s)
    if max(w,h)>4000:sys.exit('too big: choose a smaller area, or fewer pixels per metre')
    im=get('ortofoto',service='WMS',version='1.1.1',request='GetMap',layers='Ortofoto_0.16',styles='',srs='EPSG:4326',bbox=f'{LO+x0/kx},{LA+y0/ky},{LO+x1/kx},{LA+y1/ky}',width=w,height=h,format='image/png')
    im.save('photo-raw.png');d=ImageDraw.Draw(im);P=lambda x,y:((x-x0)*s,(y1-y)*s)
    step=next(g for g in(5,10,20,50,100,200,500) if g*s>=60)
    for x in range(math.ceil(x0/step)*step,int(x1)+1,step):d.line([P(x,y0),P(x,y1)],fill='magenta');d.text((P(x,0)[0]+2,2),str(x),fill='white',stroke_width=1,stroke_fill='black')
    for y in range(math.ceil(y0/step)*step,int(y1)+1,step):d.line([P(x0,y),P(x1,y)],fill='magenta');d.text((2,P(0,y)[1]+2),str(y),fill='white',stroke_width=1,stroke_fill='black')
    r=E.parse('osm.xml').getroot();N={n.get('id'):((float(n.get('lon'))-LO)*kx,(float(n.get('lat'))-LA)*ky) for n in r.iter('node')}
    INK=dict(green='lime',fairway='yellow',tee='white',bunker='orange',hole='red',water_hazard='cyan',lateral_water_hazard='cyan')
    for w in r.iter('way'):
        t={q.get('k'):q.get('v') for q in w.iter('tag')};c=INK.get(t.get('golf')) or('cyan' if t.get('natural')=='water' else None);p=[N[n.get('ref')] for n in w.iter('nd') if n.get('ref') in N]
        if not c or len(p)<2 or not any(x0<x<x1 and y0<y<y1 for x,y in p):continue
        d.line([P(*q) for q in p],fill=c,width=2);cx,cy=sum(q[0] for q in p)/len(p),sum(q[1] for q in p)/len(p);name=t.get('golf') or 'water'
        d.text(P(cx,cy),t.get('ref','') if name=='hole' else '',fill='red',font_size=24,stroke_width=2,stroke_fill='white');print(name,w.get('id'),'at',round(cx),round(cy),t.get('ref',''))
    im.save('photo.png');print('photo.png',im.size,'a line every',step,'m')
def topo():                              # the topographic map, laid in the course's grid with 2 pixels per metre
    from rasterio.warp import reproject,Resampling
    from rasterio.transform import from_origin
    z,R=17,20037508.342789;t=2*R/2**z;mx=lambda l:l*R/180;my=lambda a:math.log(math.tan(math.pi/4+math.radians(a)/2))*6378137
    x0,x1=[int((mx(LO+s*HX/kx)+R)//t) for s in(-1,1)];y0,y1=[int((R-my(LA+s*HY/ky))//t) for s in(1,-1)];M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),'u1');D=np.zeros((3,4*HY,4*HX),'u1')
    def tile(a):M[(a[1]-y0)*256:(a[1]-y0+1)*256,(a[0]-x0)*256:(a[0]-x0+1)*256]=get('topowebbcache/',layer='topowebb',style='default',tilematrixset='3857',Service='WMTS',Request='GetTile',Version='1.0.0',Format='image/png',TileMatrix=z,TileCol=a[0],TileRow=a[1])
    with cf.ThreadPoolExecutor(4) as e:list(e.map(tile,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]))
    for i in range(3):reproject(M[:,:,i],D[i],src_transform=from_origin(-R+x0*t,R-y0*t,t/256,t/256),src_crs='EPSG:3857',dst_transform=from_origin(LO-HX/kx,LA+HY/ky,.5/kx,.5/ky),dst_crs='EPSG:4326',resampling=Resampling.bilinear)
    return D.transpose(1,2,0)
def lines():
    from scipy import ndimage as ND
    v=topo();a=v.astype(float);m=np.stack([ND.median_filter(a[:,:,i],15) for i in range(3)],2);d=m-a
    f=(d[:,:,1]-d[:,:,0]>7)&(d[:,:,2]>5)&(a[:,:,0]>165)&(d[:,:,1]<75)&(np.abs(m-[203,234,255]).sum(2)>25)&(m[:,:,1]>225)   # thin and brown, on light ground
    L,_=ND.label(ND.binary_closing(f,np.ones((3,3))),np.ones((3,3)));dem=np.load('dem.npy');nr,nc=dem.shape;tall=ND.gaussian_filter(np.load('chm.npy').reshape(nr,5,nc,5).mean((1,3)),3)
    im=Image.fromarray(v);d=ImageDraw.Draw(im);rng=np.random.default_rng(1);out=[];keep=np.zeros_like(L)
    for i,s in enumerate(ND.find_objects(L),1):
        ys,xs=np.nonzero(L[s]==i);ys+=s[0].start;xs+=s[1].start
        if len(xs)<40 or max(np.ptp(ys),np.ptp(xs))<60:continue
        r,c=np.clip(ys//10,0,nr-1),np.clip(xs//10,0,nc-1);k=tall[r,c];o=k<.8;far=o.sum()<=60;h=np.median(dem[r,c][o]) if not far else np.median(dem[r,c]-k*.85);q=5*round(h/5)   # the satellite sees treetops, so open ground counts first
        keep[ys,xs]=i;j=len(xs)//2;ink=tuple(int(n) for n in rng.integers(0,170,3))
        for y,x in zip(ys,xs):im.putpixel((int(x),int(y)),ink)
        d.text((int(xs[j]),int(ys[j])),str(i),fill='red',font_size=24,stroke_width=2,stroke_fill='white')
        out.append((q,f'{i} {q}{" ?" if far or abs(h-q)>1.6 else ""}   # {h:.1f} by satellite, at {round(xs[j]/2-HX)},{round(HY-ys[j]/2)}'))
    np.save('lines.npy',keep);im.save('lines.png');open('lines.txt','w').write('# number of the line, height in metres. Write - for the height of what is not a height line.\n'+''.join(t+'\n' for _,t in sorted(out)));print('lines.png and lines.txt:',len(out),'lines,',sum(' ?' in t for _,t in out),'to look at')
def heights():
    L=np.load('lines.npy');n=0
    with open('contours.csv','w') as f:
        f.write(f'# Points on the 5 m height contours of Topografisk webbkarta, (c) Lantmateriet, CC BY 4.0, read from minkarta.lantmateriet.se.\n# metres east and north of {LA} N {LO} E, height.\n')
        for t in open('lines.txt'):
            t=t.split('#')[0].split()
            if len(t)<2 or t[1]=='-':continue
            if len(t)>2:print('left out, still with a question mark: line',t[0]);continue
            g={}
            for y,x in zip(*np.nonzero(L==int(t[0]))):g.setdefault((x//12,y//12),(x,y))      # a point every six metres
            for x,y in g.values():f.write(f'{round(x/2-HX)},{round(HY-y/2)},{t[1]}\n');n+=1
    print('contours.csv',n,'points')
{'photo':photo,'lines':lines,'heights':heights}[sys.argv[2]](*map(float,sys.argv[3:]))
