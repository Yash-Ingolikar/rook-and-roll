import subprocess, numpy as np, os
SR = 44100
D = '/tmp/sfx/dl/'
def load(path):
    raw = subprocess.run(['ffmpeg','-v','error','-i',D+path,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()
def segments(x, thr_db=-38, min_gap=0.12, min_len=0.08):
    win = int(SR*0.01); n = len(x)//win
    e = np.sqrt((x[:n*win].reshape(n,win)**2).mean(1)+1e-12)
    on = 20*np.log10(e/ (e.max()+1e-12)) > thr_db
    segs=[]; i=0
    while i<n:
        if on[i]:
            j=i
            while j<n and (on[j] or (j+int(min_gap/0.01)<n and on[j:j+int(min_gap/0.01)].any())): j+=1
            if (j-i)*0.01>=min_len: segs.append((i*win, j*win))
            i=j
        else: i+=1
    return segs
def seg(path, k, pad=0.03):
    x=load(path); s=segments(x); a,b=s[k]; p=int(pad*SR)
    return x[max(0,a-p):b+p]
def nsegs(path): return [(round(a/SR,2),round(b/SR,2)) for a,b in segments(load(path))]
def trim(x, start=0, dur=None):
    a=int(start*SR); b=len(x) if dur is None else a+int(dur*SR); x=x[a:b]
    s=segments(x, -45, 0.3, 0.01)
    if s: x=x[max(0,s[0][0]-int(.02*SR)):]
    return x
def cut(path, start=0, dur=None): return trim(load(path), start, dur)
def mix(parts):
    """parts = [(signal, delay_seconds, gain)]"""
    L=max(int(d*SR)+len(s) for s,d,g in parts); out=np.zeros(L,np.float32)
    for s,d,g in parts: a=int(d*SR); out[a:a+len(s)]+=s*g
    return out
def steps(sigs, interval):
    return mix([(s, i*interval, 1.0) for i,s in enumerate(sigs)])
def fade(x, t=0.08):
    n=min(len(x),int(t*SR)); x=x.copy(); x[-n:]*=np.linspace(1,0,n); return x
def save(x, name, maxdur=None):
    if maxdur: x=x[:int(maxdur*SR)]
    x=fade(x); pk=np.abs(x).max()+1e-9; x=x/pk*0.9
    os.makedirs('/tmp/sfxwork/out',exist_ok=True)  # listening-page clips
    p=subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-af','loudnorm=I=-18:TP=-1.5','-ar','44100','-b:a','96k',f'/tmp/sfxwork/out/{name}.mp3'],input=x.astype(np.float32).tobytes(),check=True)
    return round(len(x)/SR,2)
