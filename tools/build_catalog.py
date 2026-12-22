"""Builds the demo catalog: api/src/catalog-data.json + product photos in web/public/products/.
Photos are drawn programmatically (flat-style garments) so the repo needs no stock-photo licences.
Re-run only if you change the catalog:  python tools/build_catalog.py   (needs Pillow)"""
import json, os, random, zlib
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_IMG = os.path.join(ROOT, "web", "public", "products")
OUT_JSON = os.path.join(ROOT, "api", "src", "catalog-data.json")
W, H, S = 800, 1000, 2  # output size, supersampling factor

def hx(h): h = h.lstrip("#"); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def shade(c, f): return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (255,)

class Pen:
    def __init__(self, img): self.d = ImageDraw.Draw(img, "RGBA")
    def poly(self, pts, fill): self.d.polygon([(x * S, y * S) for x, y in pts], fill=fill)
    def ell(self, box, fill): self.d.ellipse([v * S for v in box], fill=fill)
    def rect(self, box, fill, r=0):
        b = [v * S for v in box]
        (self.d.rounded_rectangle(b, radius=r * S, fill=fill) if r else self.d.rectangle(b, fill=fill))
    def line(self, pts, fill, width=3): self.d.line([(x * S, y * S) for x, y in pts], fill=fill, width=width * S, joint="curve")

# ---- garments, drawn in an 800x1000 space ----------------------------------------------------
def tee(p, c):
    dk, lt = shade(c, .82), shade(c, 1.06)
    p.poly([(250,250),(340,225),(460,225),(550,250),(690,330),(630,430),(570,395),(570,800),(230,800),(230,395),(170,430),(110,330)], c)
    p.poly([(250,250),(110,330),(170,430),(230,395)], dk); p.poly([(550,250),(690,330),(630,430),(570,395)], dk)
    p.poly([(290,300),(330,290),(330,790),(290,790)], lt); p.ell((335,200,465,280), shade(c, .68))
def hoodie(p, c):
    dk = shade(c, .8)
    p.poly([(230,280),(330,250),(470,250),(570,280),(690,420),(690,820),(620,820),(600,430),(600,800),(200,800),(200,430),(180,820),(110,820),(110,420)], c)
    p.poly([(110,420),(230,280),(200,430),(180,820),(110,820)], dk); p.poly([(690,420),(570,280),(600,430),(620,820),(690,820)], dk)
    p.ell((300,170,500,330), shade(c, .72)); p.ell((330,215,470,330), shade(c, .45))
    p.poly([(250,610),(550,610),(580,720),(220,720)], dk)
    p.line([(370,330),(370,430)], shade(c, 1.3), 5); p.line([(430,330),(430,430)], shade(c, 1.3), 5)
    p.rect((100,800,190,830), shade(c, .7), 8); p.rect((610,800,700,830), shade(c, .7), 8)
def sweater(p, c):
    dk = shade(c, .85)
    p.poly([(240,260),(340,240),(460,240),(560,260),(690,400),(670,830),(600,830),(590,440),(590,810),(210,810),(210,440),(200,830),(130,830),(110,400)], c)
    p.poly([(110,400),(240,260),(210,440),(200,830),(130,830)], dk); p.poly([(690,400),(560,260),(590,440),(600,830),(670,830)], dk)
    p.ell((335,215,465,290), shade(c, .65)); p.rect((210,780,590,830), shade(c, .72), 6)
    p.rect((130,815,200,845), shade(c, .72), 6); p.rect((600,815,670,845), shade(c, .72), 6)
    for x in range(250, 560, 36): p.line([(x,300),(x,770)], shade(c, .95), 2)
def jeans(p, c):
    dk = shade(c, .8)
    p.poly([(240,150),(560,150),(600,300),(600,880),(430,880),(400,330),(370,880),(200,880),(200,300)], c)
    p.rect((240,150,560,200), dk); p.line([(400,200),(400,330)], dk, 4)
    p.poly([(260,215),(340,215),(330,300),(270,290)], shade(c,.9)); p.poly([(540,215),(460,215),(470,300),(530,290)], shade(c,.9))
    p.line([(215,860),(385,860)], shade(c,1.25), 3); p.line([(415,860),(585,860)], shade(c,1.25), 3)
    for x in (265,330,470,535): p.rect((x,160,x+14,195), shade(c,1.3), 3)
def shorts(p, c):
    dk = shade(c, .82)
    p.poly([(240,230),(560,230),(610,600),(430,620),(400,380),(370,620),(190,600)], c)
    p.rect((240,230,560,280), dk); p.line([(400,280),(400,380)], dk, 4)
    p.poly([(250,300),(330,300),(320,400),(260,390)], shade(c,.9)); p.poly([(550,300),(470,300),(480,400),(540,390)], shade(c,.9))
    p.line([(200,590),(380,610)], shade(c,1.2), 3); p.line([(420,610),(600,590)], shade(c,1.2), 3)
def dress(p, c):
    dk = shade(c, .85)
    p.poly([(320,150),(350,150),(380,330),(420,330),(450,150),(480,150),(500,340),(560,560),(660,900),(140,900),(240,560),(300,340)], c)
    p.poly([(240,560),(300,340),(500,340),(560,560)], shade(c,1.05)); p.rect((250,500,550,525), dk)
    p.poly([(140,900),(240,560),(320,560),(290,900)], dk); p.poly([(660,900),(560,560),(480,560),(510,900)], dk)
    p.line([(400,560),(400,900)], shade(c,.92), 3)
def jacket(p, c):
    dk = shade(c, .78)
    p.poly([(240,250),(340,230),(460,230),(560,250),(700,400),(680,800),(610,800),(600,430),(590,760),(210,760),(200,430),(190,800),(120,800),(100,400)], c)
    p.poly([(100,400),(240,250),(200,430),(190,800),(120,800)], dk); p.poly([(700,400),(560,250),(600,430),(610,800),(680,800)], dk)
    p.rect((210,730,590,790), dk); p.rect((120,780,190,815), dk, 6); p.rect((610,780,680,815), dk, 6)
    p.poly([(340,230),(460,230),(450,285),(350,285)], dk); p.line([(400,285),(400,740)], shade(c,1.5), 4)
    p.rect((250,520,330,560), shade(c,.9), 4); p.rect((470,520,550,560), shade(c,.9), 4)
def sneaker(p, c):
    dk = shade(c, .78)
    p.poly([(120,560),(300,470),(380,520),(560,500),(700,560),(700,700),(120,700)], c)
    p.poly([(120,640),(700,640),(700,700),(120,700)], (250,248,242,255)); p.poly([(120,690),(700,690),(690,730),(130,730)], (222,217,207,255))
    p.poly([(300,470),(380,520),(400,470),(330,440)], dk); p.poly([(540,530),(690,570),(690,640),(540,640)], shade(c,1.1))
    for i in range(4): p.line([(410+i*35,520-i*6),(440+i*35,560-i*6)], (250,250,250,255), 4)
    p.ell((135,570,260,640), shade(c,.9))
def boot(p, c):
    dk = shade(c, .75)
    p.poly([(250,250),(450,250),(470,520),(660,570),(700,640),(700,760),(200,760),(200,520)], c)
    p.poly([(200,730),(700,730),(700,790),(200,790)], (40,32,28,255))
    p.rect((250,250,450,300), dk); p.rect((330,470,420,490), dk); p.poly([(220,330),(250,330),(250,520),(220,520)], shade(c,1.25))
    p.ell((250,510,310,560), shade(c,.9))
def tote(p, c):
    dk = shade(c, .82)
    p.line([(300,330),(300,170),(500,170),(500,330)], dk, 14)
    p.poly([(150,330),(650,330),(670,880),(130,880)], c); p.rect((150,330,650,370), dk)
    p.rect((300,560,500,640), shade(c,1.1), 6)
def cap(p, c):
    dk = shade(c, .78)
    p.poly([(190,600),(240,420),(330,330),(470,330),(560,420),(610,600)], c)
    p.poly([(400,330),(470,330),(560,420),(610,600),(560,600),(500,420)], shade(c,.9))
    p.poly([(150,590),(650,590),(720,640),(560,660),(240,660),(80,640)], dk); p.ell((385,320,415,350), shade(c,1.25))
def belt(p, c):
    p.rect((80,470,720,540), c, 6); p.rect((80,470,720,485), shade(c,1.2), 3)
    p.rect((330,440,470,570), (196,196,190,255), 8); p.rect((355,465,445,545), shade((238,238,232,255),1), 6)
    for x in range(520, 700, 45): p.ell((x,495,x+16,511), shade(c,.55))
GARMENTS = dict(tee=tee, hoodie=hoodie, sweater=sweater, jeans=jeans, shorts=shorts, dress=dress,
                jacket=jacket, sneaker=sneaker, boot=boot, tote=tote, cap=cap, belt=belt)

def render(garment, color_hex, view):
    img = Image.new("RGBA", (W * S, H * S))
    top, bot = ((244,239,231), (228,220,208)) if view == 1 else ((214,206,194), (190,181,168))
    d = ImageDraw.Draw(img)
    for y in range(H * S):
        t = y / (H * S); d.line([(0,y),(W*S,y)], fill=tuple(int(top[i]*(1-t)+bot[i]*t) for i in range(3)) + (255,))
    shadow = Image.new("RGBA", img.size, (0,0,0,0)); ImageDraw.Draw(shadow).ellipse([150*S, 820*S, 650*S, 900*S], fill=(0,0,0,70))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(22 * S)))
    layer = Image.new("RGBA", img.size, (0,0,0,0)); GARMENTS[garment](Pen(layer), hx(color_hex) + (255,))
    if view == 2:  # detail view: tighter crop, mirrored for variety
        layer = layer.crop((100*S, 150*S, 700*S, 750*S)).resize((W*S, H*S), Image.LANCZOS).transpose(Image.FLIP_LEFT_RIGHT)
    return Image.alpha_composite(img, layer).convert("RGB").resize((W, H), Image.LANCZOS)

APP = ["XS","S","M","L","XL"]; SHOE = ["7","8","9","10","11","12"]; ONE = ["One Size"]
PRODUCTS = [
 dict(name="Everyday Tee", slug="everyday-tee", category="apparel", g="tee", price=2800, compare=None, featured=True, sizes=APP,
   colors=[("Ivory","#f1ece2"),("Black","#1f1f1f"),("Sage","#9caf88")], tags=["tee","cotton","basics","t-shirt"],
   desc="A softly structured crew-neck tee cut from 100% organic cotton jersey. Pre-washed for a lived-in feel from day one.",
   specs=["100% organic cotton, 180gsm","Relaxed regular fit","Pre-shrunk and garment dyed","Machine wash cold"]),
 dict(name="Heavyweight Hoodie", slug="heavyweight-hoodie", category="apparel", g="hoodie", price=7800, compare=9800, featured=True, sizes=APP,
   colors=[("Charcoal","#4a4a4a"),("Oat","#d8c9b0"),("Rust","#a8482b")], tags=["hoodie","sweatshirt","fleece","sale"],
   desc="Brushed-back fleece in a substantial 450gsm weight, with a double-lined hood and a roomy kangaroo pocket.",
   specs=["450gsm cotton fleece","Double-lined hood","Ribbed cuffs and hem","Oversized fit - size down for a closer fit"]),
 dict(name="Straight Leg Jeans", slug="straight-leg-jeans", category="apparel", g="jeans", price=8900, compare=None, featured=False, sizes=["28","30","32","34","36"],
   colors=[("Indigo","#2c3e63"),("Washed","#7d97b8"),("Black","#262626")], tags=["jeans","denim","trousers"],
   desc="Non-stretch Japanese selvedge-style denim with a mid rise and a clean straight leg. Built to age beautifully.",
   specs=["100% cotton denim, 12oz","Mid rise, straight leg","Five-pocket styling","Inseam 32in"]),
 dict(name="Linen Slip Dress", slug="linen-slip-dress", category="apparel", g="dress", price=11800, compare=None, featured=True, sizes=["XS","S","M","L"],
   colors=[("Sand","#d9c7a6"),("Olive","#6b7048"),("Terracotta","#b4532a")], tags=["dress","linen","summer"],
   desc="A fluid midi slip dress in washed European linen with adjustable straps and a gently flared skirt.",
   specs=["100% European linen","Adjustable straps","Midi length","Machine wash gentle"]),
 dict(name="Bomber Jacket", slug="bomber-jacket", category="apparel", g="jacket", price=14800, compare=18500, featured=True, sizes=APP,
   colors=[("Olive","#4b5239"),("Black","#222222"),("Navy","#1f2a44")], tags=["jacket","bomber","outerwear","sale"],
   desc="A lightweight water-resistant bomber with a brushed lining, ribbed trims and a concealed zip pocket.",
   specs=["Water-resistant nylon shell","Brushed cotton lining","Ribbed collar, cuffs and hem","Interior zip pocket"]),
 dict(name="Merino Crewneck", slug="merino-crewneck", category="apparel", g="sweater", price=9600, compare=None, featured=False, sizes=APP,
   colors=[("Cream","#efe6d5"),("Forest","#2f4a3a"),("Camel","#b88a52")], tags=["sweater","knit","merino","wool"],
   desc="Fine-gauge extra-fine merino that is soft against the skin, naturally temperature regulating and easy to layer.",
   specs=["100% extra-fine merino wool","Fine 12gg knit","Regular fit","Hand wash or wool cycle"]),
 dict(name="Pleated Shorts", slug="pleated-shorts", category="apparel", g="shorts", price=5400, compare=None, featured=False, sizes=APP,
   colors=[("Stone","#cfc7b5"),("Navy","#243457"),("Olive","#6f7650")], tags=["shorts","summer","chino"],
   desc="Easy pleated shorts in crisp cotton twill with a relaxed leg and a mid-thigh length.",
   specs=["100% cotton twill","Single forward pleat","Side and back pockets","Mid-thigh length"]),
 dict(name="Court Sneaker", slug="court-sneaker", category="shoes", g="sneaker", price=9500, compare=None, featured=True, sizes=SHOE,
   colors=[("White","#f3f2ee"),("Black","#262626"),("Sand","#cdbd9d")], tags=["sneakers","shoes","trainers","leather"],
   desc="A minimalist low-top court sneaker in smooth full-grain leather on a cushioned, stitched cupsole.",
   specs=["Full-grain leather upper","Cushioned leather insole","Stitched rubber cupsole","True to size"]),
 dict(name="Leather Chelsea Boot", slug="leather-chelsea-boot", category="shoes", g="boot", price=18900, compare=None, featured=False, sizes=SHOE,
   colors=[("Black","#1e1e1e"),("Tan","#a1683a"),("Espresso","#4a3022")], tags=["boots","shoes","chelsea","leather"],
   desc="A sleek Chelsea boot with elastic side gussets, a pull tab and a durable Goodyear-welted sole.",
   specs=["Calf leather upper","Goodyear-welted construction","Elastic side gussets","Fits true to size"]),
 dict(name="Canvas Tote", slug="canvas-tote", category="accessories", g="tote", price=3800, compare=None, featured=False, sizes=ONE,
   colors=[("Natural","#e4dcc8"),("Black","#222222"),("Rust","#a8482b")], tags=["bag","tote","canvas"],
   desc="A roomy everyday tote in heavy 16oz canvas with reinforced handles and an inner zip pocket.",
   specs=["16oz cotton canvas","Reinforced stitched handles","Inner zip pocket","38 x 40 x 12 cm"]),
 dict(name="Dad Cap", slug="dad-cap", category="accessories", g="cap", price=2800, compare=3500, featured=False, sizes=ONE,
   colors=[("Navy","#243457"),("Khaki","#b9a77a"),("Black","#222222")], tags=["cap","hat","sale"],
   desc="A soft, unstructured six-panel cap in washed cotton twill with a curved brim and adjustable strap.",
   specs=["100% washed cotton twill","Unstructured six-panel","Adjustable metal strap","One size fits most"]),
 dict(name="Leather Belt", slug="leather-belt", category="accessories", g="belt", price=4800, compare=None, featured=False, sizes=["S","M","L"],
   colors=[("Black","#1f1f1f"),("Tan","#a1683a")], tags=["belt","leather","accessories"],
   desc="A classic 3cm belt in vegetable-tanned Italian leather with a solid brushed-steel buckle.",
   specs=["Vegetable-tanned leather","Brushed steel buckle","3cm width","Five adjustment holes"]),
]
slugc = lambda n: n.lower().replace(" ", "-")

if __name__ == "__main__":
    os.makedirs(OUT_IMG, exist_ok=True)
    out = []
    for pr in PRODUCTS:
        rnd = random.Random(zlib.crc32(pr["slug"].encode()))  # deterministic stock levels
        images, variants = [], []
        for cname, chex in pr["colors"]:
            for view in (1, 2):
                fn = f"{pr['slug']}-{slugc(cname)}-{view}.jpg"
                render(pr["g"], chex, view).save(os.path.join(OUT_IMG, fn), quality=80, optimize=True)
                images.append(dict(url=f"/products/{fn}", alt=f"{pr['name']} in {cname}" + (" - detail" if view == 2 else ""), color=cname))
            for sz in pr["sizes"]:
                stock = rnd.choice([0, 2, 3, 5, 8, 12, 15, 20, 25])
                if pr["slug"] == "bomber-jacket" and sz == "M": stock = 2   # guaranteed low-stock demo
                variants.append(dict(sku=f"{''.join(w[0] for w in pr['slug'].split('-')).upper()}-{slugc(cname)[:3].upper()}-{sz.replace(' ','')}", size=sz, color=cname, colorHex=chex, stock=stock))
        out.append(dict(name=pr["name"], slug=pr["slug"], description=pr["desc"], category=pr["category"], tags=pr["tags"], price=pr["price"],
                        compareAtPrice=pr["compare"], featured=pr["featured"], specs=pr["specs"], images=images, variants=variants))
    skus = [v["sku"] for p in out for v in p["variants"]]
    assert len(skus) == len(set(skus)), "duplicate SKUs"
    json.dump(out, open(OUT_JSON, "w"), indent=1)
    print(len(out), "products,", sum(len(p["images"]) for p in out), "images,", sum(len(p["variants"]) for p in out), "variants")
