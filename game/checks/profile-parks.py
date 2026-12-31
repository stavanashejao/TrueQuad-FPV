from pathlib import Path
s=Path('checks/graphics-run.py').read_text().replace('Path(__file__)','Path("checks/graphics-run.py")')
s=s.replace('    page.goto','''    page.add_init_script("""{
        window.counts={};
        const p=WebGL2RenderingContext.prototype;
        for(const key of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']){
          const fn=p[key];p[key]=function(...a){
            const i=key.includes('Elements')?1:2; const n=a[i]/3;
            const instances=key.includes('Instanced')?a.at(-1):1;
            const label=key+' '+n+' x '+instances;
            counts[label]=(counts[label]||0)+n*instances;return fn.apply(this,a)
          }
        }
        let prev=requestAnimationFrame; window.requestAnimationFrame=fn=>prev(t=>{counts={};fn(t);if(Object.keys(counts).length>30)window.c=counts})
    }""")
    page.goto''').replace('        shot(label+"-air")','''        print(page.evaluate("Object.entries(window.c||{}).sort((a,b)=>b[1]-a[1]).slice(0,18)"),flush=True)
        shot(label+"-air")''')
exec(s)
