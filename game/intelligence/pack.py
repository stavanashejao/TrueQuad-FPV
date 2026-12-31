"""Prepare optional uncompressed model packs for local import using pinned HF revisions."""
import json,sys,shutil,subprocess,hashlib
from pathlib import Path
models={
 "whisper":("whisper-tiny.en","794207fec2761281fe63a23a94b7e9f53a4efbc1",["preprocessor_config.json","onnx/encoder_model_quantized.onnx","onnx/decoder_model_merged_quantized.onnx"]),
 "qwen":("Qwen3-1.7B-ONNX","3231b522c6e703b2f9b3cd8ea27426a1289a02f2",["onnx/model_q4.onnx"])
}
key=sys.argv[1]
model,rev,extra=models[key]
dest=Path(sys.argv[2] if len(sys.argv)>2 else 'build/packs')
dest.mkdir(exist_ok=True,parents=True)
cache=dest/key
cache.mkdir(exist_ok=True)
sizes={}
for name in ['config.json','generation_config.json','tokenizer.json','tokenizer_config.json']+extra:
    path=cache/Path(name).name
    if not path.exists():
        tmp=path.with_suffix('.part')
        subprocess.run(['curl','-fsSL','--retry','3',f'https://huggingface.co/onnx-community/{model}/resolve/{rev}/{name}','-o',str(tmp)],check=True)
        if name.endswith('.json'): json.loads(tmp.read_text())
        tmp.replace(path)
    if name=="onnx/model_q4.onnx":
        digest=hashlib.sha256()
        with path.open("rb") as src:
            for block in iter(lambda: src.read(1024*1024), b""): digest.update(block)
        if digest.hexdigest()!="3763020b62164be3d9c31dc6b15aa042052f5a9da846e991f6c45e0f1a6dced7":
            raise ValueError(f"Unexpected Qwen weight checksum. Remove {path} and retry.")
    sizes[name]=path.stat().st_size
files={name:cache/Path(name).name for name in sizes}
if key=="qwen":
    # Avoid copying a 2 GiB protobuf into the 32-bit WASM heap at startup.
    import onnx
    folder=cache/'external'
    folder.mkdir(exist_ok=True)
    name='onnx/model_q4.onnx'
    external=folder/'model_q4.onnx_data'
    graph=folder/'model_q4.onnx'
    external.unlink(missing_ok=True)
    model=onnx.load(str(files[name]))
    onnx.save_model(model,str(graph),save_as_external_data=True,
                    all_tensors_to_one_file=True,location=external.name,size_threshold=16384)
    del model
    files[name]=graph
    files[name+'_data']=external
    sizes={k:f.stat().st_size for k,f in files.items()}
with (dest/(key+'.apex')).open('wb') as out:
    out.write((json.dumps([key,sizes])+'\n').encode())
    for name in sizes:
        with files[name].open('rb') as src: shutil.copyfileobj(src,out)
print(sizes)
