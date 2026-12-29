"""Optional source-only WebGL regression. Run against local Vite on 5178."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        headless=True,
        executable_path="/usr/bin/chromium",
        args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
    )
    page = browser.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/check-forest", lambda r: r.fulfill(body="<body></body>", content_type="text/html"))
    page.goto("http://127.0.0.1:5178/check-forest")
    report = page.evaluate("""async () => {
      const { vegetation } = await import('/vegetation.js');
      const source=await (await fetch('/vegetation.js')).text();
      const T=await import(source.match(/"([^"]*three.js[^"]*)"/)[1]);
      const graphics=new T.WebGLRenderer({preserveDrawingBuffer:true});
      graphics.setSize(432,300);
      const scene=new T.Scene(),cam=new T.PerspectiveCamera(63,432/300,.1,700);
      const loader=new T.TextureLoader();
      const uniforms={sun:{value:new T.Vector3(-.43,.85,.29)},breeze:{value:new T.Vector2()},
        ambientC:{value:new T.Vector3(.65,.75,.91)},directC:{value:new T.Vector3(.94,.86,.72)},
        fogC:{value:new T.Vector3(.62,.71,.78)},mist:{value:0},clock:{value:1},
        shadeMap:{value:null},texel:{value:0},shadowVP:{value:new T.Matrix4()}};
      for(const [k,name] of Object.entries({twig:'twig_diff',mask:'twig_alpha',wood:'bark_diff'})){
        const tex=await loader.loadAsync('/terrain/fir_tree_01_'+name+'.jpg');
        tex.wrapS=tex.wrapT=T.RepeatWrapping;
        uniforms[k]={value:tex};
      }
      const forest=vegetation(scene,0,{ground:()=>12},{sites:[],launches:[],gaps:[]},null,0,0,uniforms);
      // Isolate one tree so clouds, water and other animated scenery cannot pass the test.
      const first=forest.items.find(([x,y,z,h])=>h>13&&h<16);
      const [x,y,z,h]=first;
      cam.position.set(x,y+h*.55,z+h*1.35);
      const seen=new Set();
      forest.update(cam.position);
      for(const mesh of forest.group.children){
        let chosen=-1;
        for(let i=0;i<mesh.count;i++){
          const m=mesh.instanceMatrix.array.subarray(i*16,i*16+16);
          if(Math.abs(m[12]-x)<.001&&Math.abs(m[14]-z)<.001)chosen=i;
          if(mesh.geometry.attributes.section && mesh.count>0)seen.add([m[0],m[5],m[10]].join());
        }
        if(chosen<0){mesh.visible=false;continue;}
        mesh.instanceMatrix.array.copyWithin(0,16*chosen,16*chosen+16);
        mesh.instanceColor.array.copyWithin(0,3*chosen,3*chosen+3);
        mesh.count=1;
      }
      const gl=graphics.getContext();
      function capture(wind,t,side=false){
        cam.position.set(x+(side?h*1.35:0),y+h*.55,z+(side?0:h*1.35));
        cam.lookAt(x,y+h*.5,z);
        uniforms.clock.value=t;
        uniforms.breeze.value.set(wind,0);
        graphics.render(scene,cam);
        let rgba=new Uint8Array(432*300*4);
        gl.readPixels(0,0,432,300,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
        return rgba;
      }
      function changes(a,b){
        let delta=0;
        for(let i=0;i<a.length;i+=4)if(Math.abs(a[i+1]-b[i+1])>3)delta++;
        return delta;
      }
      let still=capture(0,2),bent=capture(7,2);
      return {calm:changes(still,capture(0,5)),gust:changes(still,bent),
        moving:changes(bent,capture(7,5)),side:changes(still,capture(0,2,true)),
        distinct:seen.size,glError:gl.getError()};
    }""")
    browser.close()
    print(report)
    assert not errors, errors
    assert report["glError"] == 0
    assert report["calm"] == 0
    assert min(report["gust"], report["moving"], report["side"]) > 150
    assert report["distinct"] > 500
