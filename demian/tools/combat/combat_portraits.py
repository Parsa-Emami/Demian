from math import cos, sin, pi
from random import Random
from PIL import Image, ImageDraw

INK = (25, 15, 23)
GOLD = (252, 198, 109)
TILE = (80, 72)
ANCHOR = (38, 59)


def rgb(value):
    return tuple(bytes.fromhex(value))


def tint(color, amount, light=(255, 211, 158)):
    target = light if amount > 0 else (15, 6, 20)
    return tuple(round(a + abs(amount) * (b-a)) for a, b in zip(color, target))


class PixelArt:
    def __init__(self, left):
        self.image = Image.new('RGBA', TILE)
        self.pen = ImageDraw.Draw(self.image)
        self.left = left

    def point(self, x, y):
        return (79-round(x) if self.left else round(x), round(y))

    def oval(self, x, y, rx, ry, fill, edge=None):
        a, b = self.point(x, y)
        self.pen.ellipse((a-rx, b-ry, a+rx, b+ry), fill, edge)

    def patch(self, points, color, edge=None):
        self.pen.polygon([self.point(*p) for p in points], color, edge)

    def stroke(self, points, color, width=1):
        self.pen.line([self.point(*p) for p in points], color, width, joint='curve')

    def lock(self, start, bow, end, width, color, streak=.23):
        points = []
        for i in range(19):
            t = i/18
            points.append(tuple((1-t)**2*a+2*(1-t)*t*b+t*t*c for a,b,c in zip(start,bow,end)))
        for i,(a,b) in enumerate(zip(points, points[1:])):
            w = max(1, round(width*(1-(i/18)**2)))
            self.stroke([a,b], tint(color,-.54), w+2)
            self.stroke([a,b], color, w)
        self.stroke(points[2:15], tint(color,streak*.44), max(1,width//3))
        self.stroke(points[5:9], tint(color,streak))
        self.stroke(points[15:], tint(color,-.35))

    def curl(self, x, y, r, color, light):
        self.oval(x,y,r,r,tint(color,-.31),tint(color,-.6))
        self.oval(x,y-1,r-1,r-2,color)
        self.stroke([(x-r+1,y+1),(x-r+2,y-2),(x,y-r+1),(x+2,y-r+2)],tint(color,light))
        self.stroke([(x+r-1,y),(x+2,y+2),(x,y+1),(x+1,y-1)],tint(color,-.53))
        self.stroke([(x-1,y-1),(x,y-2)],tint(color,light*.75))


def portrait(slug, actor, left, expression):
    face = actor['face']
    hair = rgb(face['hair'])
    skin = rgb(actor['palette'][3])
    shade, deep, bright = tint(skin,-.24), tint(skin,-.51), tint(skin,.39,(255,240,208))
    style, jaw, beard = face['style'], face['jaw'], face['beard']
    rng = Random(slug+('-west' if left else '-east'))
    art = PixelArt(left)
    oval, line, patch = art.oval, art.stroke, art.patch
    length = actor['trail']
    side = 1 if left else -1
    if expression == 3:
        if length:
            wave = 9 if style in ('wave','swept','streak') else 4
            for i in range(7):
                x = 12+i*4
                tip = 57-abs(3-i)*4+rng.randint(-3,3)
                art.lock((x,5),(x-wave,28),(x+rng.randint(-4,4),tip),9,tint(hair,-.08*(i%3)),.19)
        return art.image
    curly = style in ('curls','cloud','tousled','coils','puff')
    long = length >= 6
    shadow = tint(hair,-.6)
    if long or curly:
        oval(34,34,25 if long else 22,23,shadow,INK)
        if long and not curly:
            for i in range(7):
                x = 12+4*i
                art.lock((34,15),(x-10,22),(x,54+rng.randint(-2,5)),9,tint(hair,-.13*(i%3)))
            if style in ('bob','wave','swept'):
                art.lock((23,18),(5,51),(14,55),8,hair)
    if curly:
        cloud = style=='cloud'
        for i in range(28):
            t = i/27*pi*1.21+.57
            x = 34+(25 if cloud else 23)*cos(t)
            y = 31-(21 if cloud else 17)*sin(t)
            if x>41 and y>22:
                continue
            art.curl(x,y,rng.randint(5,7),tint(hair,rng.uniform(-.4,.04)),.19)
    oval(38,30,22,21,shadow,INK)
    x = 43+side
    patch([(33,48),(34,60),(43,60),(44,48)],shade,deep)
    oval(x,36,16+jaw,19,shade,INK)
    patch([(x-12-jaw,30),(x+12,24),(x+15+jaw,39),(x+15+jaw,49),(x+10,56),
           (x+4,58),(x-8,55),(x-14-jaw,48)],shade,INK)
    oval(x+3,37,12+jaw,16,skin)
    patch([(x-9,38),(x+13+jaw,34),(x+14+jaw,47),(x+10,54),(x+4,56),(x-3,53)],skin)
    oval(x+7,31,7,4,bright)
    line([(x+13,34),(x+14,40)],bright,2)
    oval(x-14-jaw,42,5,6,shade,INK)
    line([(x-17-jaw,42),(x-16-jaw,39),(x-13-jaw,41),(x-15-jaw,44)],deep,2)
    if face['eyewear']=='stud' or slug in ('tiam','mohana','dandelox'):
        oval(x-15-jaw,47,2,2,GOLD,INK)
    if beard:
        patch([(x-12-jaw,40),(x-7,48),(x,51),(x+6,49),(x+13,51),(x+16,46),
               (x+14,54),(x+7,58+beard),(x-4,57),(x-13-jaw,49)],tint(hair,.09*(3-beard)),shadow)
        for i in range(8):
            a=x-9+i*3
            line([(a,51+int(i>2)),(a+1,54+int(i>2))],tint(hair,.13))
    closed = expression==2
    intense = expression==1
    eyes = [(x-3,39,5),(x+12,38,3)]
    for k,(cx,cy,r) in enumerate(eyes):
        oval(cx,cy+1,r+1,5,shade)
        if closed:
            line([(cx-r,cy-1),(cx+1,cy+1),(cx+r,cy-1)],INK,2)
        else:
            oval(cx,cy,r,4,(255,237,207))
            oval(cx+1,cy,3 if not k else 2,4,rgb(face['iris']),INK)
            oval(cx+2,cy-1,1,2,INK)
            line([(cx,cy-2),(cx+1,cy-2),(cx,cy-1)],(255,252,244))
            line([(cx-r-1,cy-4),(cx-r,cy-3),(cx+r,cy-4)],INK,2)
            if intense:
                line([(cx-r,cy-3),(cx+r,cy-2)],INK,2)
        slant = (4 if intense else -2 if closed else 1)*(1 if not k else -1)
        line([(cx-r,cy-7),(cx-1,cy-9),(cx+r,cy-8+slant)],shadow,3 if jaw>2 else 2)
    nose=x+6
    patch([(nose,40),(nose+3,45),(nose,47),(nose-2,46)],shade)
    line([(nose+1,43),(nose+2,44)],bright)
    if beard:
        line([(x,50),(x+5,48),(x+11,49)],hair,2)
    if intense or closed:
        oval(x+6,51,4,2,INK)
        line([(x+4,50),(x+8,50)],(255,230,206))
        line([(x+5,52),(x+7,52)],(186,78,74) if intense else (145,74,69))
    else:
        line([(x+1,50),(x+4,51),(x+9,50)],(107,39,34),2)
        line([(x+4,52),(x+7,52)],shade)
    glasses=face['eyewear']
    if glasses in ('red','round','square','shades','narrow'):
        rim=(134,33,39) if glasses=='red' else INK
        line([(x-16,38),(x-10,37),(x+16,36)],rim,2)
        for cx,cy,r in eyes:
            a,b = art.point(cx,cy)
            ry=4 if glasses=='narrow' else 6
            art.pen.rounded_rectangle((a-r-2,b-ry,a+r+2,b+ry),radius=6 if glasses=='round' else 3,
                outline=rim,width=2,fill=(36,27,36) if glasses=='shades' else None)
            line([(cx-r,cy-ry+2),(cx-r+2,cy-ry+2)],(203,150,108))
            if glasses=='shades':
                line([(cx-2,cy+1),(cx+1,cy-3)],(86,65,69),2)
    if style in ('crop','coils','fade','taper','puff'):
        patch([(19,32),(20,21),(28,11),(46,7),(57,14),(61,22),(54,24),(42,23),
               (32,28),(30,37),(23,36),(22,44),(18,38)],hair,INK)
        for i in range(18):
            a,b=rng.randint(20,34),rng.randint(18,32)
            line([(a,b),(a+3,b-3)],tint(hair,rng.choice([.09,-.46,.15])))
        if style in ('coils','puff','crop'):
            for j in range(3):
                for i in range(7):
                    a=22+i*5+j*2+side
                    b=24-j*6+round((i-4)**2*.32)+rng.randint(-1,1)
                    art.curl(a,b,5 if style=='coils' else 6,tint(hair,rng.uniform(-.15,.05)),rng.uniform(.13,.31))
        else:
            for i in range(6):
                art.lock((21+i,31-i*2),(36+i*2,9-i),(57+i//2,20-i),7,hair,.16+i*.02)
    elif curly:
        for j in range(3):
            for i in range(8):
                a=15+i*6+rng.randint(-1,1)+side
                b=23-j*6+round((i-5)**2*.35)+rng.randint(-1,1)
                r=rng.randint(5,7) if style!='cloud' else 8
                art.curl(a,b,r,tint(hair,rng.uniform(-.19,.06)),rng.uniform(.13,.4))
        for i in range(5):
            art.curl(15+i*3,37+rng.randint(-2,4),6,hair,.24)
        if style=='tousled':
            for i in range(4):
                art.lock((30+i*7,14),(44+i*6,17),(31+i*7,31+rng.randint(-2,3)),5,hair,.34)
    else:
        part = 44+side*(8 if style in ('wave','streak','swept') else 3)
        for i in range(6):
            art.lock((part,13+i),(55+i*2,8+i*2),(61+i//2,30+i),6,hair,.24)
        for i in range(8):
            end=(12+i*2,37+i*2 if long else 35+i)
            h=tint(hair,.39) if style=='streak' and i in (4,6) else hair
            art.lock((part+3,12+i*1.5),(9+i*4,3+i*3),end,8,h,.28)
        if style in ('fringe','bob','straight'):
            for i in range(5):
                art.lock((30+i*4,16),(37+i*3,22),(30+i*5+side,31-(i%3)),5,hair)
        if style=='kerchief':
            patch([(15,42),(8,34),(10,19),(23,7),(40,5),(54,10),(58,17),(42,16),(25,30),(20,47)],(240,165,183),INK)
            for i in range(5):
                a=16+i*7
                b=(32,21,15,11,12)[i]
                oval(a,b,3,3,(255,217,217))
                oval(a,b,1,1,(205,77,101))
            line([(13,31),(17,18),(28,10),(40,8)],(255,231,195),2)
    return art.image


def companion(left):
    a=PixelArt(left)
    coat=(66,43,41)
    a.stroke([(22,32),(9,32),(4,26),(5,18),(8,17)],INK,5)
    a.stroke([(22,32),(9,32),(4,26),(5,18),(8,17)],coat,3)
    a.oval(19,25,9,10,coat,INK)
    a.patch([(15,14),(15,3),(22,8),(29,7),(34,3),(33,17)],coat,INK)
    a.oval(24,15,10,8,coat,INK)
    for x in (21,29):
        a.oval(x,15,2,2,GOLD)
        a.stroke([(x,14),(x,16)],INK)
    a.stroke([(21,26),(20,34),(24,34)],INK,2)
    a.stroke([(24,18),(26,18)],(234,152,116))
    return a.image.crop((0,0,36,36) if not left else (44,0,80,36))
