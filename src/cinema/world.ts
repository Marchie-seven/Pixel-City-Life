import * as T from 'three'
import { H, W, ease, mix } from './script'
import { disposeTree, paint } from './geometry'
import { aim } from './lens'
import { metropolis } from './metropolis'
import { Traffic } from './traffic'

// Coordinates here and in the sprite pass always refer to the same film gate.
export class CityWorld {
  private renderer:T.WebGLRenderer
  private scene=new T.Scene()
  private root=new T.Group()
  private camera=new T.PerspectiveCamera(45,W/H,.25,720)
  private sky:T.Mesh
  private key=new T.DirectionalLight(0xffdfab,2.32)
  private traffic:Traffic
  private time={value:0}
  private point=new T.Vector3()
  private disposed=false
  constructor(canvas:HTMLCanvasElement,private lite=false) {
    const r=this.renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:!lite})
    this.resize()
    r.shadowMap.enabled=true
    r.shadowMap.type=T.PCFShadowMap
    const {scene,root,key}=this
    scene.add(root,key,key.target,new T.HemisphereLight(0xfff4ee,0xf2b7ab,1.85))
    scene.background=new T.Color(0xffe1b2)
    scene.fog=new T.FogExp2(0xf4dfce,.00365)
    Object.assign(key.shadow.camera,{near:.5,far:450,top:70,bottom:-70,left:-70,right:70})
    key.shadow.mapSize.set(2048,2048)
    key.shadow.normalBias=.051
    key.shadow.bias=-.00019
    key.castShadow=true
    const mat=paint()
    metropolis(root,mat)
    this.traffic=new Traffic(root,mat)
    this.sky=new T.Mesh(new T.SphereGeometry(580,32,18),new T.ShaderMaterial({
      uniforms:{time:this.time},side:T.BackSide,depthWrite:false,
      vertexShader:`
        varying vec3 ray;
        void main(){
          ray=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 ray;
        uniform float time;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(29.2,64.7)))*13267.); }
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        void main(){
          vec3 v=normalize(ray);
          float h=max(.001,v.y);
          vec3 c=mix(vec3(1.,.87,.7),vec3(.24,.60,.79),smoothstep(.0,.53,h));
          vec2 p=floor(vec2(178.,260.)*v.xz/(h+.12))/vec2(42.,22.);
          p.x+=time*.026;
          float n=noise(p)*.68+noise(p*2.6)*.24+noise(p*6.)*.08;
          float cloud=smoothstep(.07,.2,h)*step(.57,n);
          c=mix(c,mix(vec3(.93,.81,.77),vec3(1.,.96,.83),step(.63,n)),cloud);
          float sun=distance(v,normalize(vec3(-.48,.24,-1.)));
          c+=vec3(.5,.33,.13)*pow(max(0.,1.-sun),5.)+vec3(.3,.39,.55)*step(sun,.044);
          gl_FragColor=vec4(c,1.);
        }`
    }))
    scene.add(this.sky)
    const river=new T.Mesh(new T.PlaneGeometry(930,58),new T.ShaderMaterial({
      uniforms:{time:this.time},
      vertexShader:`
        varying vec2 coords;
        void main(){
          coords=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform float time;
        varying vec2 coords;
        void main(){
          vec2 v=floor(coords*vec2(2.,5.))/vec2(2.,5.);
          float w=.3*sin(v.x*.53+time)+.28*sin(v.y*2.-time)+.35*sin(v.y*.6+v.x*.23+time*.35);
          vec3 c=mix(vec3(.13,.48,.55),vec3(.42,.74,.76),.5+.5*w);
          if(w>.66)c=vec3(.98,.91,.7);
          c=mix(c,vec3(.89,.81,.72),smoothstep(92.,415.,abs(v.x)));
          gl_FragColor=vec4(c,1.);
        }`
    }))
    river.rotation.x=-Math.PI/2
    river.position.set(0,-2,-173)
    root.add(river)
  }
  // Keep sprites on their own pixel grid. Bound the 3D buffer independently
  // so a 4K display cannot quadruple the GPU load.
  resize(){
    const canvas=this.renderer.domElement
    const width=canvas.parentElement?.clientWidth || W
    const pixels=Math.min(this.lite?1152:1920, Math.ceil(width*Math.min(window.devicePixelRatio||1,2)))
    const height=Math.round(pixels*H/W)
    if(canvas.width===pixels&&canvas.height===height)return false
    this.renderer.setSize(pixels,height,false)
    return true
  }
  draw(t:number){
    this.time.value=t
    const {focus}=aim(this.camera,t);
    (this.scene.fog as T.FogExp2).density=mix(.00365,.00212,ease(t,51,57)*(1-ease(t,64,68)))
    this.root.scale.y=.25+.75*ease(t,22,31)-.38*ease(t,65,72)
    this.sky.position.copy(this.camera.position)
    const {key}=this
    key.target.position.copy(focus)
    key.position.copy(focus).add(this.point.set(-86,128,47))
    const size=mix(45,155,ease(t,52,60)*(1-ease(t,62,68)))
    const shadow=key.shadow.camera
    if(shadow.top!==size){
      shadow.left=shadow.bottom=-size
      shadow.top=shadow.right=size
      shadow.updateProjectionMatrix()
    }
    this.traffic.draw(t)
    this.renderer.render(this.scene,this.camera)
  }
  project(x:number,y:number,z:number) {
    this.point.set(x,y*this.root.scale.y,z).project(this.camera)
    return {x:Math.round(W*.5*(1+this.point.x)),y:Math.round(H*.5*(1-this.point.y))}
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    disposeTree(this.scene)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
