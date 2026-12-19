import torch, sys, time
from diffusers import StableDiffusionXLPipeline, DPMSolverMultistepScheduler
torch.set_num_threads(4)
pipe = StableDiffusionXLPipeline.from_pretrained('Lykon/dreamshaper-xl-lightning', torch_dtype=torch.bfloat16, variant='fp16')
pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, algorithm_type='sde-dpmsolver++', use_karras_sigmas=True)
prompt = sys.argv[1]; seeds = [int(s) for s in sys.argv[2].split(',')]; out = sys.argv[3]
neg = 'blurry, lowres, cropped, cut off feet, extra limbs, deformed hands, text, watermark, busy background, shadow, dark background'
for s in seeds:
    t = time.time()
    img = pipe(prompt, negative_prompt=neg, num_inference_steps=6, guidance_scale=2.0, width=832, height=1216, generator=torch.Generator().manual_seed(s)).images[0]
    img.save(f'{out}_{s}.png'); print('seed', s, round(time.time() - t), 's', flush=True)
