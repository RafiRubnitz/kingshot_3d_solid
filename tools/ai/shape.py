import sys, time, torch
sys.path.insert(0, '' + __import__('os').environ.get('HUNYUAN_DIR', '/opt/Hunyuan3D-2') + '')
from PIL import Image
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FloaterRemover, DegenerateFaceRemover
torch.set_num_threads(4)
pipe = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained('tencent/Hunyuan3D-2mini', subfolder='hunyuan3d-dit-v2-mini-turbo', use_safetensors=False, device='cpu', dtype=torch.float32)
try: pipe.enable_flashvdm(topk_mode='merge')
except Exception as e: print('no flashvdm', e)
pipe.to('cpu', torch.float32); pipe.vae.float(); pipe.model.float(); pipe.conditioner.float()
img = Image.open(sys.argv[1]).convert('RGBA')
t = time.time()
mesh = pipe(image=img, num_inference_steps=int(sys.argv[3]) if len(sys.argv) > 3 else 5, octree_resolution=320, num_chunks=20000, generator=torch.manual_seed(12345), output_type='trimesh')[0]
import trimesh; parts = mesh.split(only_watertight=False)
if len(parts) > 1:  # drop floaters but keep real pieces (a boot can come out as its own part)
    big = max(len(m.faces) for m in parts); keep = [m for m in parts if len(m.faces) > 0.02 * big]
    print('parts', len(parts), 'kept', len(keep), sorted((len(m.faces) for m in parts), reverse=True)[:6], flush=True)
    mesh = trimesh.util.concatenate(keep)
print('shape', round(time.time() - t), 's', len(mesh.vertices), len(mesh.faces), flush=True)
mesh.export(sys.argv[2])
