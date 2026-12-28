# Araslöv Golf & Resort at Färlöv, Skåne, the north course: what the general builder (../course.py) needs to know.
NAME='Araslöv, Norra';VAR='ARASLOV_NORRA';OUT='araslovnorra.js'
LA,LO=56.0651,14.0932                 # origin of the metre grid
HX,HY=620,540                         # half width and half height of the area, m
BBOX=(14.0830,56.0600,14.1034,56.0702)
RING='74601596'                       # OpenStreetMap way: the club's boundary
OOBHOLES=(6,8,9,11,13,14,18)   # the white stakes in the club's course guide
DROP=['823176913','823176914','823176915','823176916','823176918','823176919','823176920','823176935']   # OpenStreetMap ways: ponds as they were before the south course was rebuilt, and a bunker
# hole, metres from the orange (not used here: the red), red, blue, yellow and white tee, par, stroke index: tees 48, 52, 58 and 62 in the club's course guide of 2026
CARD="""1 363 363 363 454 461 5 14|2 149 149 149 166 176 3 10|3 305 305 305 362 381 4 6|4 396 396 396 480 536 5 2|5 274 274 321 321 328 4 12|6 215 215 261 261 267 4 16|7 93 93 100 100 115 3 18|8 269 269 269 315 334 4 4|9 264 264 316 316 341 4 8|10 323 323 368 368 378 4 5|11 130 130 130 141 160 3 15|12 298 298 298 354 372 4 7|13 272 272 335 335 348 4 17|14 413 413 413 496 508 5 1|15 104 104 146 146 154 3 9|16 393 393 393 486 507 5 11|17 282 282 345 345 380 4 13|18 293 293 293 341 376 4 3"""
CLEAR={2:5,5:3,17:6}                   # openings in the wood that the photo shows
TEES=('orange','red','blue','yellow','white')
GUIDE={};WALL=[];DITCH=[];OOB=[];SPOT=[];VIA={}
# ---- traced from Lantmateriet's aerial photo, and the same for both courses ----
exec(open(HERE+'/araslov.py').read());at,DRAWN=move(LA,LO)
# lines of play, from the back tee to the middle of the green, in the metres of araslov.py
LINES={1:[(-290,452),(-150,588),(0,690),(52,750)],2:[(86,681),(161,519)],3:[(209,552),(270,370),(246,187)],4:[(290,132),(352,330),(365,480),(328,658)],5:[(399,570),(433,720),(424,888)],6:[(382,993),(290,960),(205,925),(172,851)],7:[(112,889),(107,777)],
 8:[(-24,807),(-190,790),(-250,850),(-303,911)],9:[(-332,896),(-270,740),(-290,580)],10:[(-285,446),(-225,620),(-82,752)],11:[(-76,689),(37,801)],12:[(122,657),(240,706),(340,810),(393,891)],13:[(492,948),(502,760),(477,605)],14:[(433,597),(450,420),(424,270),(386,195),(402,150),(399,98)],
 15:[(384,61),(239,116)],16:[(189,70),(135,225),(95,380),(52,550)],17:[(42,626),(-60,495),(-125,438),(-232,391)],18:[(-333,380),(-370,575),(-430,635),(-528,650)]}
LINES=dict(zip(LINES,at(LINES.values())))
