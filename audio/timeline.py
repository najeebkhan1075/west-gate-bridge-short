# West Gate Bridge Collapse picture/sound timeline. DUR is measured voice.wav.
import json, os, wave
FPS=30
_HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(_HERE)
VOICE=os.path.join(ROOT,"voice","voice.wav")
def _voice_dur():
    with wave.open(VOICE,"rb") as w: return w.getnframes()/w.getframerate()
DUR=_voice_dur(); TOTAL=int(round(DUR*FPS)); fr=lambda f:f/FPS
WORDS=json.load(open(os.path.join(ROOT,"voice","words.json"),encoding="utf-8"))
def word_start(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["start"])
def word_end(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["end"])
SENT={0:0.0,1:3.937,2:8.319,3:13.174,4:17.779,5:19.852,6:22.427,7:24.695,8:27.715,9:32.403,10:36.701,11:39.804,12:42.406,13:46.538,14:50.67,15:56.248,16:60.992}
HOOK_END=SENT[1]; SETTING_END=SENT[2]; HOOP=SENT[2]; SLIP=11.82
BURST=SENT[6]; BURST_SENT=SENT[7]; BLAST=33.062; WALL=34.765
GALLONS=SENT[7]; WAVE=SENT[8]; TEA=14.588; WAKE=SENT[15]; SNAP=SENT[10]
DIED2=SENT[16]; LUCKILY=SENT[6]; UNLUCKY=SENT[7]; VAT=SENT[12]; HOOPS=SENT[12]
STRAIN=46.538; BALLOON=SENT[14]; POP=51.5; AFTER=SENT[15]; CENTURY=SENT[16]
THEATRE=SENT[16]; STILL=SENT[16]; END=DUR
QUAKE=33.062  # span snaps: music dead stop, respectful quiet to analogy
DROPOUT_START=QUAKE; RETURN=SENT[12]; CRASH=SNAP; BOWL_ANALOGY=SENT[12]; LAKE=SENT[15]
SECTIONS=[("hook",0.0,HOOK_END),("setting",HOOK_END,SETTING_END),("action",SETTING_END,QUAKE),("dropout",QUAKE,SNAP),("return",SNAP,BOWL_ANALOGY),("bowl",BOWL_ANALOGY,BALLOON),("consequence",BALLOON,LAKE),("callback",LAKE,DUR)]
def words(path): return json.load(open(path,encoding="utf-8"))
