"""Builds the 19 sounds Yash picked (Dec 16) into public/sets/warriors/sounds/.
Walk sounds are cut to an exact loop (whole number of steps); attacks start near the swing."""
import subprocess, numpy as np, sys, os
sys.argv=['x']; exec(open(__file__.replace('game.py','build.py')).read().split('out={}')[0])  # helpers + paths
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../apps/web/public')+'/sets/warriors/sounds/'
os.makedirs(OUT, exist_ok=True)
def loop_steps(sigs, interval):
    L=int(len(sigs)*interval*SR); out=np.zeros(L,np.float32)
    for i,s in enumerate(sigs):
        a=int(i*interval*SR); n=min(len(s),L-a); out[a:a+n]+=s[:n]
    return out
def write(x, name, loop=False):
    pk=np.abs(x).max()+1e-9; x=x/pk*0.9
    if not loop: x=fade(x, 0.06)
    af='loudnorm=I=-18:TP=-1.5' 
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-af',af,'-ar','44100','-ac','1','-b:a','80k',OUT+name+'.mp3'],input=x.astype(np.float32).tobytes(),check=True)
    print(name, round(len(x)/SR,2))
step=lambda f: cut(f)
# walk
write(loop_steps([step(f'{MS}{i:02d}.wav') for i in (1,2,3,4,5,6)],0.36),'walk-pawn',True)
write(mix([(loop_steps([step(x) for x in ls(FW+'boots-leather-step-*.wav')],0.5),0,1),(cut(RP+'inventory/armor-light.wav'),0.0,0.45)])[:int(2.0*SR)],'walk-king',True)
write(loop_steps([step(P+f) for f in ['step_cloth1.ogg','step_cloth2.ogg','step_cloth3.ogg','step_cloth4.ogg']],0.42),'walk-queen',True)
write(loop_steps([step(x) for x in ls(TS+'mud-steps-*.wav')][:4],0.36),'walk-archer',True)
write(loop_steps([cut('horse-gallop-on-different-surfaces/archive_2_x/ground.mp3')]*4,0.43),'walk-knight',True)
write(mix([(cut('spinning-wheel-0/spinning.ogg'),0,1),(cut('spinning-wheel-0/spinning.ogg'),1.1,1),(cut(ls('chain-winch-sounds/winch_x/*.wav')[0],0,1.2),0.3,0.5)])[:int(2.2*SR)],'walk-rook',True)
# attack
write(mix([(cut(SC+'1.ogg'),0,1),(cut(SC+'5.ogg'),0.45,1)]),'attack-pawn')
write(mix([(cut(ls(RP+'battle/sword-unsheathe*.wav')[0]),0,0.9),(cut(ls(RP+'battle/swing*.wav')[0]),0.55,1),(cut(SC+'8.ogg'),0.8,1)]),'attack-king')
write(cut('fantasy-magic-spell/fantasy_magic_button_1.mp3',0,2.6),'attack-queen')
write(mix([(cut(ls(FW+'arrow-grab-from-quiver-*.wav')[0]),0,0.8),(cut('battle-sound-effects/battle_sound_effects_0_x/battle_sound_effects/Bow.wav'),0.5,1)]),'attack-archer')
write(mix([(cut(SW+'4.ogg'),0,1),(cut(SC+'2.ogg'),0.25,0.9)]),'attack-knight')  # the sword half of "hooves + sword": hooves come from the gallop
write(mix([(cut('25-cc0-bang-firework-sfx/25-CC0-bang-sfx_x/cannon_02.ogg'),0,1),(cut('fireball-1/105016__julien-matthey__jm-fx-fireball-01.wav'),0.25,0.8)]),'attack-rook')
# defeat
write(mix([(cut('5-hit-sounds-dying/5Hit_Sounds_x/ogg/die1.ogg'),0,1),(cut(ls(BF+'falling_*.ogg')[0]),0.4,0.8)]),'defeat-pawn')
write(mix([(seg('female-hurt-grunts-groans/female_hurt_grunts_groans_1.ogg',3),0,1),(cut('swishes-sound-pack/swishes_x/swishes/swish-12.wav'),0.6,0.6)]),'defeat-queen')
write(mix([(cut(ls(BF+'breaking_*.ogg')[0]),0,1),(seg(GR,6),0.4,0.9)]),'defeat-archer')
tr=cut('horse-trotting/Trot.ogg',3,1.8); write(mix([(cut('zebra-whinny/zebra.ogg',0,1.4),0,1),(tr*np.linspace(1,0.1,len(tr)).astype(np.float32),0.9,0.8)]),'defeat-knight')
write(cut('cannon-hit-wall/cannon_hit_wall.ogg',0,3),'defeat-rook')
# king
write(cut('mystery-sting/mystery_sting.ogg',0,3),'check')
write(cut('classic-fanfare-lick/fanfare_3.ogg'),'checkmate')
