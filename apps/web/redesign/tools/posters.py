"""Generate the still sculptures and two wide editorial crops from the particle renderer."""
from pathlib import Path
import tempfile
import numpy as np
from PIL import Image
out=Path(__file__).resolve().parents[1]/'media'
tmp=Path(tempfile.gettempdir())/'urja-studio-27'
for i in range(5):
 im=Image.open(tmp/f'ignite{i}.png')
 small=im.resize((1280,800),Image.Resampling.LANCZOS)
 alpha=np.asarray(small.getchannel('A'),dtype='float32')
 small.putalpha(Image.fromarray((np.round(alpha/8)*8).clip(0,255).astype('uint8')))
 small.save(out/f'figure{i}.webp',quality=87,method=5)
 if i not in (0,2,3):continue
 bg=Image.open(next((out.parents[1]/'public/backdrops').glob(f'0{i}*.webp'))).convert('RGB').resize((1680,945))
 im=im.resize((1320,825))
 bg.paste(im,(378,65),im)
 file={0:'sprint',2:'hockey-night',3:'drive'}[i]
 bg.crop((0,106,1680,857)).save(out/(file+'.webp'),quality=91,method=5)
