import * as T from 'three'

export type Vec = [number,number,number]
const colors=new Map<number,T.Color>()
function color(c:number){
  if(!colors.has(c))colors.set(c,new T.Color(c))
  return colors.get(c)!
}
export function rand(i:number){
  const n=Math.sin(i*78.233+1)*43758
  return n-Math.floor(n)
}
export function choose<T>(values:readonly T[],i:number){return values[Math.floor(rand(i)*values.length)]}

// A block is baked once, including its trim, windows and plants. One buffer
// per city block keeps draw calls low without disabling frustum culling.
export class Blocks {
  private vertices:number[]=[]
  private colors:number[]=[]
  private indices:number[]=[]
  private uvs:number[]=[]
  private offset:Vec=[0,0,0]
  private angle=0
  private sin=0
  private cos=1
  at(x:number,y:number,z:number,angle:number,build:()=>void){
    const start=this.offset, a=this.angle
    this.offset=this.point(x,y,z)
    this.rotate(angle+a)
    build()
    this.offset=start
    this.rotate(a)
  }
  private rotate(angle:number){
    this.angle=angle
    this.cos=Math.cos(angle);this.sin=Math.sin(angle)
  }
  private point(x:number,y:number,z:number):Vec{
    return [this.offset[0]+x*this.cos+z*this.sin,this.offset[1]+y,this.offset[2]+z*this.cos-x*this.sin]
  }
  face(a:Vec,b:Vec,c:Vec,d:Vec,tint:number,shade=1,uv?:number[]){
    const k=this.vertices.length/3,co=color(tint)
    for(const p of [a,b,c,d]){
      const [x,y,z]=this.point(...p)
      this.vertices.push(x,y,z)
      this.colors.push(co.r*shade,co.g*shade,co.b*shade)
    }
    if(uv)this.uvs.push(...uv)
    this.indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  // The height origin is the bottom, the two plan axes are centred.
  box(x:number,y:number,z:number,w:number,h:number,l:number,tint:number){
    const a=x-w/2,b=x+w/2,m=y+h,f=z+l/2,r=z-l/2
    this.face([a,y,f],[b,y,f],[b,m,f],[a,m,f],tint)
    this.face([b,y,r],[a,y,r],[a,m,r],[b,m,r],tint,.92)
    this.face([b,y,f],[b,y,r],[b,m,r],[b,m,f],tint,.95)
    this.face([a,y,r],[a,y,f],[a,m,f],[a,m,r],tint,.89)
    this.face([a,m,f],[b,m,f],[b,m,r],[a,m,r],tint,1.05)
    if(y>0)this.face([a,y,r],[b,y,r],[b,y,f],[a,y,f],tint,.65)
  }
  flat(x:number,y:number,z:number,w:number,l:number,tint:number){
    const a=x-w/2,b=x+w/2,f=z+l/2,r=z-l/2
    this.face([a,y,f],[b,y,f],[b,y,r],[a,y,r],tint)
  }
  ring(x:number,y:number,z:number,low:number,high:number,h:number,tint:number,n=8){
    const pt=(i:number,r:number,dy:number):Vec=>[x+Math.sin(Math.PI*2*i/n)*r,y+dy,z+Math.cos(Math.PI*2*i/n)*r]
    for(let i=0;i<n;i++){
      this.face(pt(i,low,0),pt(i+1,low,0),pt(i+1,high,h),pt(i,high,h),tint,.92+.08*(i%2))
      if(high>0)this.face(pt(i,high,h),pt(i+1,high,h),[x,y+h,z],[x,y+h,z],tint)
    }
  }
  beam(from:Vec,to:Vec,r:number,tint:number){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),d=b.clone().sub(a).normalize()
    const right=new T.Vector3(Math.abs(d.y)>.95?1:0,Math.abs(d.y)>.95?0:1,0).cross(d).normalize().multiplyScalar(r/2)
    const up=d.clone().cross(right)
    const section=[right.clone().add(up),up.clone().sub(right),right.clone().add(up).negate(),right.clone().sub(up)]
    const p=(v:T.Vector3,i:number)=>v.clone().add(section[i%4]).toArray() as Vec
    for(let i=0;i<4;i++)this.face(p(a,i),p(a,i+1),p(b,i+1),p(b,i),tint)
  }
  get empty(){return !this.indices.length}
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    if(this.uvs.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uvs,2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  put(parent:T.Object3D,material:T.Material,shadow=true){
    const mesh=new T.Mesh(this.geometry(),material)
    mesh.castShadow=shadow;mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
}

export const ink=0x263445,brass=0xf9b956,cream=0xffe2ae,verdigris=0x287375,red=0xc54831
export const paint=()=>new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
export function disposeTree(scene:T.Object3D){
  const stuff=new Set<T.BufferGeometry|T.Material|T.Texture>()
  scene.traverse(node=>{
    if(node instanceof T.DirectionalLight)node.shadow.dispose()
    if(!(node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Line))return
    if(node instanceof T.InstancedMesh) node.dispose()
    stuff.add(node.geometry)
    for(const mat of Array.isArray(node.material)?node.material:[node.material]){
      stuff.add(mat)
      if(mat.map)stuff.add(mat.map)
    }
  })
  for(const item of stuff)item.dispose()
  scene.clear()
}
