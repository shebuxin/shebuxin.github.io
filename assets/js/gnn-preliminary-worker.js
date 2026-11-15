importScripts('gnn-preliminary-model.js'+self.location.search);
self.onmessage=event=>{try{self.postMessage({result:self.GNNPreliminary.trainModel(event.data)});}catch(error){self.postMessage({error:error.message});}};
