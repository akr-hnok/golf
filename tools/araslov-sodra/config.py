# Araslöv Golf & Resort at Färlöv, Skåne, the south course after its rebuilding of 2024-2025: what the general builder (../course.py) needs to know.
NAME='Araslöv, Södra';VAR='ARASLOV_SODRA';OUT='araslovsodra.js'
LA,LO=56.0590,14.0934                 # origin of the metre grid
HX,HY=600,880                         # half width and half height of the area, m
BBOX=(14.0835,56.0508,14.1033,56.0672)
RING='74601596'                       # OpenStreetMap way: the club's boundary
OOBHOLES=(1,3,4,5,10,18)   # the white stakes in the club's course guide
DROP=['823176913','823176914','823176915','823176916','823176918','823176919','823176920','823176935']   # OpenStreetMap ways: ponds as they were before the south course was rebuilt, and a bunker
# hole, metres from the orange, red, blue, yellow and white tee, par, stroke index: tees 42, 46, 52, 56 and 63 in the club's course guide of 2026. Its sixth, 60, is left out
CARD="""1 334 364 420 443 529 5 7|2 93 106 117 126 163 3 11|3 223 266 299 322 331 4 5|4 354 383 442 483 518 5 17|5 268 299 343 369 403 4 1|6 239 266 297 342 370 4 15|7 124 140 158 168 215 3 3|8 249 281 310 310 372 4 13|9 241 268 303 324 352 4 9|10 270 298 316 364 386 4 6|11 285 320 345 400 425 5 18|12 207 225 257 278 298 4 16|13 249 280 310 340 379 4 2|14 248 265 294 336 390 4 10|15 115 125 140 155 189 3 8|16 346 374 423 462 488 5 4|17 74 79 94 104 136 3 12|18 201 220 265 270 284 4 14"""
CLEAR={2:5,8:5,12:5,16:7}             # openings in the wood that the photo shows
TEES=('orange','red','blue','yellow','white')
GUIDE={};WALL=[];DITCH=[];OOB=[];SPOT=[];VIA={}
# ---- traced from Lantmateriet's aerial photo, and the same for both courses ----
exec(open(HERE+'/araslov.py').read());at,DRAWN=move(LA,LO)
# lines of play, from the back tee to the middle of the green, in the metres of araslov.py
LINES={1:[(-236,228),(-60,195),(60,130),(140,0),(183,-48)],2:[(209,-143),(204,-306)],3:[(183,-347),(330,-382),(450,-372),(503,-351)],4:[(539,-361),(430,-510),(393,-600),(388,-680),(420,-760),(419,-831)],5:[(390,-875),(180,-893),(-14,-913)],6:[(-52,-859),(100,-725),(160,-573)],7:[(256,-629),(193,-418)],
 8:[(14,-422),(-130,-290),(-148,-210),(-121,-122)],9:[(-37,-147),(-145,30),(-209,160)],10:[(-292,251),(-240,50),(-190,-60),(-162,-123)],11:[(-247,-76),(-222,-300),(-160,-390),(-94,-449)],12:[(131,-541),(70,-680),(10,-740),(-38,-784)],13:[(-56,-881),(170,-832),(260,-825),(317,-801)],14:[(366,-775),(325,-640),(285,-520),(246,-404)],
 15:[(123,-378),(146,-192)],16:[(108,-202),(50,-50),(-20,75),(-130,130),(-174,171)],17:[(-290,248),(-420,296)],18:[(-560,269),(-533,440),(-535,552)]}
LINES=dict(zip(LINES,at(LINES.values())))
EDGE={1:[RING,at([[(-138,172),(-115,140),(-90,112),(-50,101),(-25,97),(10,78),(38,45),(64,-15),(68,-35)]])[0]]}   # by the local rules, the 16th fairway is out of bounds from the 1st
