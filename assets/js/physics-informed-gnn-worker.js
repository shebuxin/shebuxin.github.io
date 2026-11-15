importScripts('physics-informed-gnn-model.js'+self.location.search);
self.onmessage=event=>{
  try{
    const models={};
    for(const kind of ['data','physics']){
      const settings={...event.data,lambda:kind==='data'?0:event.data.lambda};
      models[kind]=self.PhysicsInformedGNN.trainModel(settings,(epoch,total)=>self.postMessage({type:'progress',kind,epoch,total}));
    }
    self.postMessage({type:'result',models});
  }catch(error){self.postMessage({type:'error',error:error.message});}
};
