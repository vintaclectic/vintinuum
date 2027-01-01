#!/usr/bin/env python3
"""Compare two keypages.js folders. usage: compare.py <before> <after>"""
import json,sys,os
import numpy as np
from PIL import Image
a,b=sys.argv[1:3]; A=json.load(open(a+'/pages.json')); B=json.load(open(b+'/pages.json')); n=0
for k in A:
    if k not in B: print(k,'missing after'); continue
    x=np.asarray(Image.open(f'{a}/{k}.png').convert('RGB')).astype(int); y=np.asarray(Image.open(f'{b}/{k}.png').convert('RGB')).astype(int)
    px='size %sx%s -> %sx%s'%(x.shape[1],x.shape[0],y.shape[1],y.shape[0]) if x.shape!=y.shape else '%d px'%int((abs(x-y).max(2)>16).sum())
    d=[f for f in('status','text','boxes','sideways','errors') if A[k][f]!=B[k][f]]
    same = px=='0 px' and not d; n+=not same
    print(f"{k:42s} {'same' if same else 'CHANGED  picture: '+px+'  '+' '.join(d)}")
print(f'{len(A)-n} of {len(A)} views identical')
