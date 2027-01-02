// Shared GPU mesh. Only the painted skin is rasterised; controls and faces stay in the DOM.
(() => {
  'use strict';
  window.BioboroSoftBodies = function () {
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
    const surfaces=new Set(), images=new Map();
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=768;
    let gl, program, buffer, index, locations, dead=false, lost=false, failed=false;
    const textures=new Map();
    const vertex=`
      precision mediump float;
      attribute vec2 aUV;
      varying vec2 vUV;
      uniform vec2 uStrain, uTrail, uPoke;
      uniform float uPress;
      uniform vec4 uWave0, uWave1, uWave2;
      vec2 ripple(vec2 p, vec4 w) {
        vec2 d=p-w.xy;
        float r=length(d), age=w.z;
        float band=(r-age*.67)/.13;
        return d/max(r,.025)*sin(r*30.-age*19.)*exp(-band*band-age*5.5)*w.w;
      }
      void main() {
        vUV=aUV;
        vec2 q=aUV-.5;
        float edge=smoothstep(.16,.55,length(q));
        vec2 p=.5+(q+vec2(uStrain.x*q.x+uStrain.y*q.y,
          uStrain.y*q.x-uStrain.x*q.y))/sqrt(1.-dot(uStrain,uStrain));
        p+=uTrail*edge*edge;
        vec2 d=aUV-uPoke;
        p-=(d+q*.38)*exp(-dot(d,d)/.032)*uPress*.28;
        p+=ripple(aUV,uWave0)+ripple(aUV,uWave1)+ripple(aUV,uWave2);
        // A transparent border leaves room for recoil and moving appendages.
        gl_Position=vec4((p.x-.5)*2./1.24,(.5-p.y)*2./1.24,0.,1.);
      }`;
    const fragment=`
      precision mediump float;
      varying vec2 vUV;
      uniform sampler2D uSkin;
      uniform vec2 uPoke;
      uniform float uPress;
      void main() {
        vec4 c=texture2D(uSkin,vUV);
        vec2 d=vUV-uPoke;
        float dent=exp(-dot(d,d)/.019);
        float rim=exp(-pow((length(d)-.13)/.055,2.));
        c.rgb*=1.-uPress*dent*.2;
        c.rgb+=uPress*rim*.035;
        gl_FragColor=c;
      }`;
    function hide(s) {
      s.skin.classList.remove('elastic-ready');
      s.skin.parentElement?.classList.remove('elastic-holder');
      for (const f of s.face) f.el.style.translate='';
    }
    function compile(type,source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
        gl.deleteShader(shader); throw Error('Skin shader unavailable');
      }
      return shader;
    }
    function initialise() {
      try {
        gl ||= sheet.getContext('webgl',{
          alpha:true,antialias:false,depth:false,stencil:false,
          premultipliedAlpha:false,powerPreference:'low-power'
        });
        if (!gl) return false;
        const vs=compile(gl.VERTEX_SHADER,vertex), fs=compile(gl.FRAGMENT_SHADER,fragment);
        program=gl.createProgram();
        gl.attachShader(program,vs); gl.attachShader(program,fs); gl.linkProgram(program);
        gl.deleteShader(vs); gl.deleteShader(fs);
        if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Skin mesh unavailable');
        gl.useProgram(program);
        const points=[], triangles=[], n=24;
        for (let y=0;y<=n;y++) for (let x=0;x<=n;x++) points.push(x/n,y/n);
        for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
          const a=y*(n+1)+x,b=a+1,c=a+n+1,d=c+1;
          triangles.push(a,c,b,b,c,d);
        }
        buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
        index=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(triangles),gl.STATIC_DRAW);
        const uv=gl.getAttribLocation(program,'aUV');
        gl.enableVertexAttribArray(uv); gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
        locations={};
        for (const key of ['Strain','Trail','Poke','Press','Wave0','Wave1','Wave2'])
          locations[key]=gl.getUniformLocation(program,'u'+key);
        gl.uniform1i(gl.getUniformLocation(program,'uSkin'),0);
        gl.enable(gl.SCISSOR_TEST); gl.clearColor(0,0,0,0);
        lost=false;
        return true;
      } catch {
        failed=true;
        for (const s of surfaces) hide(s);
        return false;
      }
    }
    sheet.addEventListener('webglcontextlost',e=>{
      e.preventDefault(); lost=true; textures.clear();
      for (const s of surfaces) hide(s);
    });
    sheet.addEventListener('webglcontextrestored',()=>{
      if (!dead && initialise()) for (const s of surfaces) s.dirty=true;
    });
    const enabled=initialise();
    function image(kind) {
      if (!images.has(kind)) {
        const im=new Image();
        im.src='assets/access/'+kind+'.webp';
        images.set(kind,im);
      }
      return images.get(kind);
    }
    function texture(kind) {
      if (textures.has(kind)) return textures.get(kind);
      const im=image(kind);
      if (!im.complete || !im.naturalWidth) return null;
      const t=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
      textures.set(kind,t);
      return t;
    }
    function spring(s,key,target,dt,stiffness=170,damping=18) {
      const velocity=key+'V';
      s[velocity]+=(stiffness*(target-s[key])-damping*s[velocity])*dt;
      s[key]+=s[velocity]*dt;
    }
    function attach(skin,kind) {
      const c=document.createElement('canvas'), context=c.getContext('2d');
      c.className='elastic-skin'; c.setAttribute('aria-hidden','true');
      skin.prepend(c);
      const face=[];
      const anchors=[['.left',.4035,.451],['.right',.597,.465],['.mouth',.502,.614],
        ['.gasp',.5,.615],['.grin',.505,.60]];
      for (const [selector,x,y] of anchors) {
        const el=skin.querySelector(selector);
        if (el) face.push({el,x,y});
      }
      skin.querySelectorAll('.extra-eyes .eye').forEach((el,i)=>{
        const p=[[.295,.565],[.705,.575],[.435,.305],[.565,.285]][i];
        if (p) face.push({el,x:p[0],y:p[1]});
      });
      const s={skin,kind,canvas:c,context,face,dirty:true,held:false,
        x:0,y:0,xV:0,yV:0,tx:0,ty:0,txV:0,tyV:0,press:0,pressV:0,
        px:.5,py:.5,waves:[],clock:0,last:-1,pixels:0,span:1,angle:0,alive:true};
      surfaces.add(s); image(kind);
      function local(clientX,clientY) {
        const r=skin.getBoundingClientRect();
        let x=clientX-(r.left+r.width/2),y=clientY-(r.top+r.height/2);
        try {
          const parent=getComputedStyle(skin.parentElement), own=getComputedStyle(skin);
          const matrix=new DOMMatrix(parent.transform).multiply(new DOMMatrix(own.transform));
          const det=matrix.a*matrix.d-matrix.b*matrix.c;
          if (Math.abs(det)>.001) {
            const u=(matrix.d*x-matrix.c*y)/det;
            y=(-matrix.b*x+matrix.a*y)/det; x=u;
          }
          return [clamp(.5+x/s.span,.1,.9),clamp(.5+y/s.span,.1,.9)];
        } catch {
          return [clamp((clientX-r.left)/Math.max(1,r.width),.1,.9),
            clamp((clientY-r.top)/Math.max(1,r.height),.1,.9)];
        }
      }
      function wave(x,y,strength=.017) {
        s.waves.push({x,y,age:0,strength});
        if (s.waves.length>3) s.waves.shift();
        s.dirty=true;
      }
      return {
        press(x,y) { if (!s.alive) return; [s.px,s.py]=local(x,y); s.held=true; wave(s.px,s.py); },
        move(x,y) { if (s.held) [s.px,s.py]=local(x,y); },
        release() { if (!s.held) return; s.held=false; wave(s.px,s.py,.012); },
        bump(dx,dy,power) {
          if (!s.alive || !Number.isFinite(power)) return;
          const a=Math.atan2(dy,dx)-s.angle, k=clamp(power,0,1);
          s.xV-=Math.cos(2*a)*k*2.8; s.yV-=Math.sin(2*a)*k*2.8;
          s.txV-=Math.cos(a)*k*.45; s.tyV-=Math.sin(a)*k*.45;
          wave(.5+Math.cos(a)*.28,.5+Math.sin(a)*.28,.018*k);
        },
        setKind(next) { if (s.kind!==next) {s.kind=next;s.dirty=true;hide(s);image(next);} },
        reset() {
          s.held=false; s.waves=[];
          for (const key of ['x','y','xV','yV','tx','ty','txV','tyV','press','pressV']) s[key]=0;
          s.dirty=true; hide(s);
        },
        step(dt,vx,vy,span,time,angle=0,stop=false) {
          if (!s.alive || dead || !enabled || failed || lost || !context) return;
          if (![dt,vx,vy,span,time].every(Number.isFinite) || span<=0) return;
          s.span=span;
          if (stop) {hide(s);return;}
          dt=clamp(dt,0,.04); s.clock+=dt;
          s.angle=angle*Math.PI/180;
          const cosine=Math.cos(s.angle),sine=Math.sin(s.angle),u=vx*cosine+vy*sine;
          vy=-vx*sine+vy*cosine;vx=u;
          const v=Math.hypot(vx,vy)/span, a=Math.atan2(vy,vx);
          const stretch=clamp(v*.016,0,s.held ? .095 : .13);
          spring(s,'x',Math.cos(2*a)*stretch,dt);
          spring(s,'y',Math.sin(2*a)*stretch,dt);
          spring(s,'tx',clamp(-vx/span*.014,-.055,.055),dt,90,12);
          spring(s,'ty',clamp(-vy/span*.014,-.055,.055),dt,90,12);
          spring(s,'press',s.held?.92:0,dt,210,19);
          const norm=Math.hypot(s.x,s.y);
          if (norm>.2) {s.x*=.2/norm;s.y*=.2/norm;s.xV*=.4;s.yV*=.4;}
          s.tx=clamp(s.tx,-.065,.065);s.ty=clamp(s.ty,-.065,.065);
          s.press=clamp(s.press,-.15,1.05);
          for (const w of s.waves) w.age+=dt;
          s.waves=s.waves.filter(w=>w.age<1.15);
          // Bound the combined spatial gradient, including rapid repeated presses during a hit.
          const amplitude=s.waves.reduce((sum,w)=>sum+w.strength,0);
          const waveGain=Math.min(1,.022/Math.max(.001,amplitude))/
            (1+.8*Math.max(0,s.press)+2*Math.hypot(s.x,s.y));
          if (time-s.last<1/30 && !s.dirty) return;
          try {
          const t=texture(s.kind);
          if (!t) return;
          const pixels=clamp(Math.ceil(span*1.24*Math.min(1.5,window.devicePixelRatio||1)/16)*16,80,768);
          if (pixels!==s.pixels) {c.width=c.height=pixels;s.pixels=pixels;}
          gl.viewport(0,0,pixels,pixels);gl.scissor(0,0,pixels,pixels);gl.clear(gl.COLOR_BUFFER_BIT);
          gl.bindTexture(gl.TEXTURE_2D,t);
          gl.uniform2f(locations.Strain,s.x,s.y);gl.uniform2f(locations.Trail,s.tx,s.ty);
          gl.uniform2f(locations.Poke,s.px,s.py);gl.uniform1f(locations.Press,s.press);
          for (let i=0;i<3;i++) {
            const w=s.waves[i];
            gl.uniform4f(locations['Wave'+i],w?.x||0,w?.y||0,w?.age||0,(w?.strength||0)*waveGain);
          }
          gl.drawElements(gl.TRIANGLES,24*24*6,gl.UNSIGNED_SHORT,0);
          context.clearRect(0,0,pixels,pixels);
          context.drawImage(sheet,0,768-pixels,pixels,pixels,0,0,pixels,pixels);
          for (const f of face) {
            const fy=s.kind==='crimson' && f.el.matches('.mouth') ? .643 : f.y;
            const qx=f.x-.5,qy=fy-.5, area=Math.sqrt(1-s.x*s.x-s.y*s.y);
            const edge=clamp((Math.hypot(qx,qy)-.16)/.39,0,1);
            const e=edge*edge*(3-2*edge),dx=f.x-s.px,dy=fy-s.py;
            const dent=Math.exp(-(dx*dx+dy*dy)/.032)*s.press*.28;
            let x=(qx+s.x*qx+s.y*qy)/area-qx+s.tx*e*e-(dx+qx*.38)*dent;
            let y=(qy+s.y*qx-s.x*qy)/area-qy+s.ty*e*e-(dy+qy*.38)*dent;
            for (const w of s.waves) {
              const dx=f.x-w.x,dy=fy-w.y,r=Math.hypot(dx,dy),band=(r-w.age*.67)/.13;
              const k=Math.sin(r*30-w.age*19)*Math.exp(-band*band-w.age*5.5)*w.strength*waveGain/Math.max(r,.025);
              x+=dx*k;y+=dy*k;
            }
            f.el.style.translate=(x*span).toFixed(2)+'px '+(y*span).toFixed(2)+'px';
          }
          skin.classList.add('elastic-ready');
          skin.parentElement?.classList.add('elastic-holder');
          s.last=time;s.dirty=false;
          } catch {
            failed=true;
            for (const surface of surfaces) hide(surface);
          }
        },
        destroy() { if (!s.alive) return; s.alive=false;hide(s);c.remove();surfaces.delete(s); }
      };
    }
    return {
      attach,
      reset() { for (const s of surfaces) {s.held=false;s.waves=[];hide(s);} },
      destroy() {
        dead=true;
        for (const s of surfaces) {hide(s);s.canvas.remove();}
        surfaces.clear();images.clear();
        if (gl && !lost) {
          for (const t of textures.values()) gl.deleteTexture(t);
          gl.deleteBuffer(buffer);gl.deleteBuffer(index);gl.deleteProgram(program);
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
        textures.clear();
      }
    };
  };
})();
