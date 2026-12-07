export function webWorkerCode() {
  let scrib = {};
  scrib.show = data => { self.postMessage({ action: 'show', data }); };

  self.addEventListener('message', function(e) {
    const { functionString, parameters, code } = e.data;
    try {
      if (code === undefined) {
        eval('_myfunction=' + functionString);
        const result = _myfunction(...parameters);
        self.postMessage({ action: 'result', data: result });
      } else {
        const result = eval(code);
        self.postMessage({ action: 'result', data: result });
      }
    } catch (error) {
      scrib.show('Error...' + error.message + functionString);
      self.postMessage({ error: error.message });
    }
  });
}
