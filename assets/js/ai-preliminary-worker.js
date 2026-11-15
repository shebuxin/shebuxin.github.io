/* Keep repeated training off the page's UI thread. */
importScripts('ai-preliminary-model.js' + self.location.search);
self.onmessage = event => {
  try {self.postMessage({result:self.AIPreliminary.train(event.data)});}
  catch(error) {self.postMessage({error:error.message});}
};
