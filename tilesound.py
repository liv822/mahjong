# Short, highly damped modal impulses of hard resin contacting a padded tabletop.
import numpy as np, math, json,base64,wave
sr=24000
samples=[]
rng=np.random.default_rng(29)
def noise(n,f,band):
 u=np.fft.rfftfreq(n,1/sr)
 a=np.fft.irfft(np.fft.rfft(rng.normal(size=n))*np.exp(-.5*((u-f)/band)**2),n)
 return a/a.std()
def hit(material,rate):
 t=np.arange(int(sr*.132))/sr
 # Damped edge contact, mid body and optional cloth thud
 out=np.zeros_like(t)
 for hz,width,fall,gain in [(5200,2500,.0019,.45),(2150,1030,.0051,.58),(1650,350,.007,.32),(875,420,.0065,.24),(560,170,.008,.13)]:
  out+=noise(len(t),hz*rate,width)*np.exp(-t/fall)*gain*.61
 for hz,fall,gain in [(1560,.006,.59),(2430,.0041,.43),(840,.0062,.38),(3050,.0035,.37),(1013,.005,.42)]:
  out+=np.sin(hz*rate*2*np.pi*t)*gain*np.exp(-t/fall)
 if material=='floor':
  out=out*.61+1.05*np.sin(2*np.pi*t*(222*rate-590*t))*np.exp(-t/.012)+.52*np.sin(2*np.pi*t*(440*rate-1860*t))*np.exp(-t/.009)
  out+=noise(len(t),460,240)*np.exp(-t/.011)*.35
 # Short diffuse reflections
 s=out.copy()
 reverb=noise(len(t),1650,1500)*np.exp(-t/.024)
 reverb[:20]=0
 out+=.021*np.convolve(s,reverb,mode='full')[:len(t)]
 for sec,amp in [(.003,.16),(.007,.12),(.009,.13),(.013,.08),(.020,.08),(.026,.05),(.037,.04),(.05,.028)]:
  offset=round(sec*sr)
  out[offset:]+=s[:-offset]*amp
 out[:5]*=np.linspace(.12,1,5)
 return np.tanh(out*.93)
def stagger(notes):
 n=round((notes[-1][0]+.16)*sr);out=np.zeros(n)
 for start,mat,v,hz in notes:
  pulse=hit(mat,hz)
  i=round(start*sr);out[i:i+len(pulse)]+=pulse*v
 return out
H='rim';D='floor'
for j in range(3):
 c=stagger([(0,H,.93,.88+.06*j),(.011,D,.8,.94+.03*j),(.047+.004*j,H,.50,1.02),(.049+.004*j,D,.38,.92)])
 samples.append(c)
samples.append(stagger([(0,H,.67,1.08),(.011,D,.32,1.17)]))
samples.append(stagger([(0,D,.4,1.),(.019,H,.66,1.02),(.026,H,.26,.9)]))
samples.append(stagger([(0,H,.63,1.08),(.071,H,.82,.97),(.074,D,.89,.96),(.093,H,.54,.92),(.154,H,.35,1.07)]))
samples.append(stagger([(0,H,.77,1.03),(.024,H,.82,.92),(.079,H,.88,1.07),(.146,H,.74,.92),(.15,D,.95,.98),(.197,H,.37,1.09)]))
s=[np.int16(x*24000) for x in samples]
with wave.open('knocks2.wav','wb') as w:
 w.setparams((1,2,sr,0,'NONE',''));w.writeframes(np.hstack([np.hstack([x,np.zeros(6500,dtype=np.int16)]) for x in s]).tobytes())
open('src/hits.json','w').write(json.dumps([base64.b64encode(a.tobytes()).decode() for a in s]))
