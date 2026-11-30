"""Assemble the narrated demo: raw/s1..s7.mp4 + raw/s*.aiff + end card -> final/qday-check-demo.mp4"""
import json, os, subprocess, shutil
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = f'{HERE}/raw'; B = f'{HERE}/build'; OUT = f'{HERE}/final'
shutil.rmtree(B, ignore_errors=True); os.makedirs(B); os.makedirs(OUT, exist_ok=True)
dur = lambda f: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout)
F = '/System/Library/Fonts/Helvetica.ttc'
def card():
    im = Image.new('RGB', (1280, 720), (246, 247, 251)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 1280, 10), fill=(75, 63, 216))
    d.text((110, 230), 'Q-Day Check', font=ImageFont.truetype(F, 78, index=1), fill=(75, 63, 216))
    d.text((112, 335), 'Is your website ready for quantum computers?', font=ImageFont.truetype(F, 34), fill=(27, 29, 42))
    for i, l in enumerate(['qday-check.vercel.app', 'github.com/shineyrbl-byte/qday-check', 'Post-quantum TLS checker · Shor\'s algorithm on a browser simulator · MIT licence']):
        d.text((112, 420 + i * 44), l, font=ImageFont.truetype(F, 26 if i < 2 else 21), fill=(92, 96, 117))
    im.save(f'{B}/card.png')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', f'{B}/card.png', '-t', '4.5', '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', f'{RAW}/s8.mp4'], check=True)
card()
segs = []
for k, _ in json.load(open(f'{HERE}/narration.json')):
    v, a = f'{RAW}/{k}.mp4', f'{RAW}/{k}.aiff'
    D = max(dur(v), dur(a) + 0.9)
    out = f'{B}/{k}.mp4'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', v, '-i', a,
        '-filter_complex', f'[0:v]tpad=stop_mode=clone:stop_duration={D},trim=duration={D},setpts=PTS-STARTPTS[v];[1:a]adelay=350|350,apad,atrim=duration={D},aresample=48000[a]',
        '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '20', '-r', '30', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', out], check=True)
    segs.append(out)
open(f'{B}/list.txt', 'w').write(''.join(f"file '{s}'\n" for s in segs))
final = f'{OUT}/qday-check-demo.mp4'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{B}/list.txt', '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', final], check=True)
print(final, round(dur(final), 1), 's', os.path.getsize(final) // 1024, 'KB')
