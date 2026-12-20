import torch
from PIL import Image, ImageOps
from diffusers import StableDiffusionXLImg2ImgPipeline, DPMSolverMultistepScheduler
torch.set_num_threads(4)
pipe = StableDiffusionXLImg2ImgPipeline.from_pretrained('Lykon/dreamshaper-xl-lightning', torch_dtype=torch.bfloat16, variant='fp16')
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, algorithm_type='sde-dpmsolver++', use_karras_sigmas=True)
import sys
src = ImageOps.mirror(Image.open(sys.argv[1] if len(sys.argv) > 1 else 'front_7.png').convert('RGB'))
p = sys.argv[2] if len(sys.argv) > 2 else 'back view of a medieval foot soldier seen from behind, back of steel helmet with red plume, back of steel armor, red tabard back, no face visible, full body, plain light grey background, game character render'
for strength in (0.55, 0.7):
    img = pipe(p, image=src, strength=strength, num_inference_steps=10, guidance_scale=2.0, negative_prompt='face, eyes, front view, sword pommel facing viewer', generator=torch.Generator().manual_seed(3)).images[0]
    img.save(f'back_{int(strength*100)}.png'); print('back', strength, flush=True)
