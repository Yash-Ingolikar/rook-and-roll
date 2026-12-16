from lib import *
import json, glob, os
P='footsteps-leather-cloth-armor/footsteps_x/footsteps/'
FW='fantasy-weapons-and-apparel-sfx-library/weapons-apparel_x/sfx/'
TS='fantasy-sound-effects-tinysized-sfx/tinysized_x/sfx-cc0/'
FZ='fantozzis-footsteps-grasssand-stone/Fantozzi-footsteps_x/Fantozzi-footsteps/ogg/Fantozzi-'
MS='metal-footsteps-on-concrete/metal_steps_48k24b_x/metal_steps_'
SW='20-sword-sound-effects-attacks-and-clashes/sword_-_starninjas_1_x/sword - StarNinjas/sword.'
SC='20-sword-sound-effects-attacks-and-clashes/sword_clash_-_starninjas_0_x/sword_clash.'
RP='rpg-sound-pack/rpg_sound_pack_x/RPG Sound Pack/'
R8='80-cc0-rpg-sfx/80-CC0-RPG-SFX_0_x/'
BF='75-cc0-breaking-falling-hit-sfx/sfx_breaking_and_falling_x/bfh1_'
MW='100-cc0-metal-and-wood-sfx/100-CC0-wood-metal-SFX_x/'
GR='grunts-male-death-and-pain/death%20pain%20grunts.wav'
HD='hurt-death-sound-effect-for-character/death%20sound%20effect_x/'
def ls(pat): return [p[len(D):] for p in sorted(glob.glob(D+pat))]
def rel(p): return p[len(D):]
out={}
def opt(slot, key, label, sig, src):
    d=save(sig, f'{slot}-{key}', 3.2); out.setdefault(slot,[]).append(dict(key=key,label=label,file=f'{slot}-{key}.mp3',dur=d,src=src))
step=lambda f: cut(f)
# ---- WALK
opt('walk-pawn','A','Armoured boots on stone', steps([step(f'{MS}{i:02d}.wav') for i in (1,2,3,4,5,6)],0.36),'metal-footsteps-on-concrete')
opt('walk-pawn','B','Metal armour clinks', steps([step(P+f) for f in ['step_metal.ogg','step_metal (2).ogg','step_metal (3).ogg','step_metal (4).ogg']*2][:6],0.36),'footsteps-leather-cloth-armor')
opt('walk-pawn','C','Boots + chainmail rattle', mix([(steps([step(f'{FZ}StoneL1.ogg'),step(f'{FZ}StoneR1.ogg'),step(f'{FZ}StoneL2.ogg'),step(f'{FZ}StoneR2.ogg'),step(f'{FZ}StoneL3.ogg'),step(f'{FZ}StoneR3.ogg')],0.36),0,1),(cut(RP+'inventory/chainmail1.wav'),0.05,0.5),(cut(RP+'inventory/chainmail2.wav'),1.1,0.5)]),'fantozzi + rpg-sound-pack')
opt('walk-king','A','Heavy slow steps on stone', steps([step(f'{FZ}Stone{s}.ogg') for s in ['L1','R1','L2','R2','L3']],0.55),'fantozzis-footsteps')
opt('walk-king','B','Leather boots + armour', mix([(steps([step(x) for x in ls(FW+'boots-leather-step-*.wav')]*2,0.5),0,1),(cut(RP+'inventory/armor-light.wav'),0.0,0.45)]),'fantasy-weapons-and-apparel + rpg-sound-pack')
opt('walk-king','C','Leather boots', steps([step(P+f) for f in ['step_lth1.ogg','step_lth2.ogg','step_lth33.ogg','step_lth4.ogg','step_lth1.ogg']],0.52),'footsteps-leather-cloth-armor')
opt('walk-queen','A','Soft cloth steps (gown)', steps([step(P+f) for f in ['step_cloth1.ogg','step_cloth2.ogg','step_cloth3.ogg','step_cloth4.ogg','step_cloth1.ogg','step_cloth2.ogg']],0.42),'footsteps-leather-cloth-armor')
opt('walk-queen','B','Light steps on sand', steps([step(f'{FZ}Sand{s}.ogg') for s in ['L1','R1','L2','R2','L3','R3']],0.42),'fantozzis-footsteps')
opt('walk-queen','C','Cloth steps + jewellery', mix([(steps([step(P+f) for f in ['step_cloth1.ogg','step_cloth2.ogg','step_cloth3.ogg','step_cloth4.ogg','step_cloth1.ogg']],0.42),0,1),(cut(RP+'inventory/beads.wav'),0.1,0.35)]),'footsteps-leather-cloth-armor + rpg-sound-pack')
opt('walk-archer','A','Leather boots + quiver', mix([(steps([step(x) for x in ls(FW+'boots-leather-step-*.wav')]+[step(ls(FW+'boots-leather-step-*.wav')[0])]*2,0.36),0,1),(cut(ls(FW+'quiver-leather-squeeze-*.wav')[0]),0.2,0.55),(cut(ls(FW+'quiver-leather-squeeze-*.wav')[3]),1.25,0.55)]),'fantasy-weapons-and-apparel')
opt('walk-archer','B','Quick leather steps', steps([step(P+f) for f in ['step_lth1.ogg','step_lth2.ogg','step_lth33.ogg','step_lth4.ogg']*2][:7],0.32),'footsteps-leather-cloth-armor')
opt('walk-archer','C','Steps on grass/earth', steps([step(x) for x in ls(TS+'mud-steps-*.wav')]+[step(ls(TS+'soil-steps-*.wav')[0])],0.36),'fantasy-sound-effects-tinysized')
opt('walk-knight','A','Horse trotting', cut('horse-trotting/Trot.ogg',0,2.8),'horse-trotting (CC0)')
opt('walk-knight','B','Horse galloping', cut('horse-gallop-loop/gallop_01.ogg',0,2.8),'horse-gallop-loop (CC-BY 3.0, needs credit)')
opt('walk-knight','C','Gallop on hard ground', steps([cut('horse-gallop-on-different-surfaces/archive_2_x/ground.mp3')]*6,0.43),'horse-gallop-on-different-surfaces (CC-BY 4.0, needs credit)')
opt('walk-rook','A','Wooden wheels rattling', steps([cut('wood-wobbling-rattling/qubodup-wobble_x/qubodup-wobble/qubodup-wobble1.wav'),cut('wood-wobbling-rattling/qubodup-wobble_x/qubodup-wobble/qubodup-wobble2.wav')]*2,0.75),'wood-wobbling-rattling')
opt('walk-rook','B','Heavy rolling rumble', cut('bowling-ball-rolling/qubodup-bowling-roll_x/qubodup-bowling-roll/qubodup-bowling_roll.ogg',0,2.6),'bowling-ball-rolling')
opt('walk-rook','C','Creaking wheel + chain', mix([(cut('spinning-wheel-0/spinning.ogg'),0,1),(cut('spinning-wheel-0/spinning.ogg'),1.1,1),(cut(ls('chain-winch-sounds/winch_x/*.wav')[0],0,1.2),0.3,0.5)]),'spinning-wheel + chain-winch')
# ---- ATTACK
opt('attack-pawn','A','Sword swing + hit', mix([(cut(SW+'1.ogg'),0,1),(cut(SC+'3.ogg'),0.25,0.8)]),'20-sword-sound-effects')
opt('attack-pawn','B','Two sword clashes', mix([(cut(SC+'1.ogg'),0,1),(cut(SC+'5.ogg'),0.45,1)]),'20-sword-sound-effects')
opt('attack-pawn','C','Swoosh + shield bash', mix([(cut('swishes-sound-pack/swishes_x/swishes/swish-3.wav'),0,1),(cut('10-impactshield-blocks/impact_-_starninjas_x/impact.2.ogg'),0.2,1)]),'swishes + 10-impactshield-blocks')
opt('attack-king','A','Big sword draw + heavy swing', mix([(cut(ls(RP+'battle/sword-unsheathe*.wav')[0]),0,0.9),(cut(ls(RP+'battle/swing*.wav')[0]),0.55,1),(cut(SC+'8.ogg'),0.8,1)]),'rpg-sound-pack + 20-sword')
opt('attack-king','B','Ringing steel clash', mix([(cut(ls(FW+'sword-knife-clash-*.wav')[5]),0,1),(cut(RP+'battle/magic1.wav' if os.path.exists(D+RP+'battle/magic1.wav') else ls(R8+'blade_*.ogg')[0]),0.3,0.7)]),'fantasy-weapons-and-apparel + 80-cc0-rpg')
opt('attack-king','C','Blade slash', mix([(cut(ls(R8+'blade_*.ogg')[1]),0,1),(cut(ls(R8+'blade_*.ogg')[2]),0.35,0.9)]),'80-cc0-rpg-sfx')
opt('attack-queen','A','Uncork + magic sparkle', mix([(cut(TS+'vial-glass-uncork-01.wav'),0,1),(cut('cure-magic/curemagic_x/Cure1.wav'),0.4,0.9)]),'tinysized + cure-magic')
opt('attack-queen','B','Potion throw + glass smash', mix([(cut(TS+'bottle-glass-uncork-01.wav'),0,1),(cut('swishes-sound-pack/swishes_x/swishes/swish-6.wav'),0.45,0.8),(cut(ls(BF+'glass_breaking_*.ogg')[0]),0.8,1)]),'tinysized + swishes + 75-cc0-breaking')
opt('attack-queen','C','Magic spell', cut('fantasy-magic-spell/fantasy_magic_button_1.mp3',0,2.6),'fantasy-magic-spell')
opt('attack-archer','A','Bow twang + arrow', mix([(cut(ls(FW+'arrow-grab-from-quiver-*.wav')[0]),0,0.8),(cut('battle-sound-effects/battle_sound_effects_0_x/battle_sound_effects/Bow.wav'),0.5,1)]),'fantasy-weapons + battle-sound-effects (CC0 option)')
opt('attack-archer','B','Arrow whoosh + hit', mix([(cut('battle-sound-effects/battle_sound_effects_0_x/battle_sound_effects/swish_2.wav'),0,1),(cut(ls(R8+'wood_*.ogg')[0]),0.35,0.8)]),'battle-sound-effects + 80-cc0-rpg')
opt('attack-archer','C','Whistling arrow', mix([(cut('battle-sound-effects/battle_sound_effects_0_x/battle_sound_effects/Bow.wav'),0,1),(cut(TS+'tin-whistle-whoosh-01.wav'),0.15,0.8)]),'battle-sound-effects + tinysized')
opt('attack-knight','A','Charging hooves + sword', mix([(cut('horse-trotting/Trot.ogg',0,1.2),0,0.8),(cut(SW+'4.ogg'),1.0,1),(cut(SC+'2.ogg'),1.25,0.9)]),'horse-trotting + 20-sword')
opt('attack-knight','B','Heavy melee hit', cut('3-melee-sounds/melee%20sounds_x/melee sounds/melee sound.wav'),'3-melee-sounds')
opt('attack-knight','C','Lance strike on shield', mix([(cut('swishes-sound-pack/swishes_x/swishes/swish-9.wav'),0,1),(cut('10-impactshield-blocks/impact_-_starninjas_x/impact.6.ogg'),0.2,1)]),'swishes + 10-impactshield-blocks')
opt('attack-rook','A','Cannon blast', cut('cannon-fire/cannon_fire.ogg',0,3),'cannon-fire')
opt('attack-rook','B','Cannon + fireball whoosh', mix([(cut('25-cc0-bang-firework-sfx/25-CC0-bang-sfx_x/cannon_02.ogg'),0,1),(cut('fireball-1/105016__julien-matthey__jm-fx-fireball-01.wav'),0.25,0.8)]),'25-cc0-bang + fireball')
opt('attack-rook','C','Short punchy cannon', cut('25-CC0-bang-firework-sfx/25-CC0-bang-sfx_x/cannon_04.ogg'.replace('25-CC0-bang-firework','25-cc0-bang-firework')),'25-cc0-bang')
# ---- DEFEAT
opt('defeat-pawn','A','Proud dying groan', seg(GR,1),'grunts-male-death-and-pain')
opt('defeat-pawn','B','Hurt cry + armour falls', mix([(cut(HD+'3.mp3'),0,1),(cut(ls(BF+'metal_falling_*.ogg')[0]),0.5,0.8)]),'hurt-death + 75-cc0-breaking')
opt('defeat-pawn','C','Short death grunt + thud', mix([(cut('5-hit-sounds-dying/5Hit_Sounds_x/ogg/die1.ogg'),0,1),(cut(ls(BF+'falling_*.ogg')[0]),0.4,0.8)]),'5-hit-sounds-dying + 75-cc0-breaking')
opt('defeat-queen','A','Scream', cut('female-scream-1/female_scream_1.ogg'),'female-scream-1')
opt('defeat-queen','B','High scream', cut('female-high-pitched-scream-sfx/screams.ogg',0,2.2),'female-high-pitched-scream')
opt('defeat-queen','C','Pained groan + dust whoosh', mix([(seg('female-hurt-grunts-groans/female_hurt_grunts_groans_1.ogg',3),0,1),(cut('swishes-sound-pack/swishes_x/swishes/swish-12.wav'),0.6,0.6)]),'female-hurt-grunts + swishes')
opt('defeat-archer','A','Bow snaps (wood crack)', mix([(cut(TS+'wood-twigs-break-01.wav'),0,1),(cut(ls(MW+'wood_falling_*.ogg')[0]),0.5,0.7)]),'tinysized + 100-cc0-metal-and-wood')
opt('defeat-archer','B','Bow cracks + cry', mix([(cut(ls(BF+'breaking_*.ogg')[0]),0,1),(seg(GR,6),0.4,0.9)]),'75-cc0-breaking + grunts')
opt('defeat-archer','C','Snap + weapon dropped', mix([(cut(TS+'wood-twigs-break-02.wav'),0,1),(cut(ls(BF+'falling_*.ogg')[2]),0.45,0.8)]),'tinysized + 75-cc0-breaking')
opt('defeat-knight','A','Horse whinny + gallops away', mix([(cut('zebra-whinny/zebra.ogg',0,1.4),0,1),(cut('horse-trotting/Trot.ogg',3,1.8)*np.linspace(1,0.1,int(1.8*SR))[:len(cut('horse-trotting/Trot.ogg',3,1.8))],0.9,0.8)]),'zebra-whinny (CC-BY, needs credit) + horse-trotting')
opt('defeat-knight','B','Rider grunt + hooves fade', mix([(seg(GR,4),0,1),(cut('horse-trotting/Trot.ogg',3,2.0)*np.linspace(1,0.05,len(cut('horse-trotting/Trot.ogg',3,2.0))),0.4,0.8)]),'grunts + horse-trotting (all CC0)')
opt('defeat-knight','C','Rider falls (armour crash)', mix([(seg(GR,7),0,1),(cut(ls(BF+'metal_falling_*.ogg')[1]),0.3,0.9)]),'grunts + 75-cc0-breaking (all CC0)')
opt('defeat-rook','A','Cannon blown apart', cut('cannon-hit-wall/cannon_hit_wall.ogg',0,3),'cannon-hit-wall')
opt('defeat-rook','B','Explosion + wood debris', cut('chunky-explosion/Chunky%20Explosion.mp3',0,3),'chunky-explosion')
opt('defeat-rook','C','Metal shatters', mix([(cut(ls(BF+'metal_hit_*.ogg')[0]),0,1),(cut(ls(BF+'breaking_*.ogg')[2]),0.15,1),(cut(ls(BF+'metal_falling_*.ogg')[0]),0.5,0.8)]),'75-cc0-breaking-falling-hit')
# ---- CHECK / CHECKMATE
opt('check','A','War horn', cut('their-coming-generic-horn-sound/theircoming3.ogg',0,3),'their-coming horn')
opt('check','B','Mystery sting', cut('mystery-sting/mystery_sting.ogg',0,3),'mystery-sting')
opt('check','C','War drums', cut('horde-war-drums-loop/horde_war_drums_by_william_hector.wav',0,2.8),'horde-war-drums')
opt('checkmate','A','Sad trumpet + crown rolls', mix([(cut('game-over-trumpet-sfx/losetrumpet.ogg'),0,1),(cut(ls(BF+'metal_falling_*.ogg')[0]),1.0,0.7),(cut('coin-drop/coin_drop.ogg'),1.5,0.8)]),'game-over-trumpet + 75-cc0 + coin-drop')
opt('checkmate','B','Victory fanfare', cut('classic-fanfare-lick/fanfare_3.ogg'),'classic-fanfare-lick')
opt('checkmate','C','Sword drops, crown rolls, drums', mix([(cut(ls(BF+'metal_falling_*.ogg')[1]),0,1),(cut('coin-drop/coin_drop.ogg'),0.5,0.9),(cut('horde-war-drums-loop/horde_war_drums_by_william_hector.wav',0,2.2),0.9,0.7)]),'75-cc0 + coin-drop + horde-war-drums')
json.dump(out, open('/tmp/sfxwork/out/options.json','w'), indent=1)
print(sum(len(v) for v in out.values()),'clips')
