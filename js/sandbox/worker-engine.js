import { scrib } from '../shared/scrib.js';
import { webWorkerCode } from './web-worker.js';

export const worker = {};

worker.processHTML = function(code) {
  if (code.includes('<style>')) return code;
  const markdownPrompt = /^\/\/>\s*md/i;
  if (true) {
    return marked.parse(marked.parse(code.replace(markdownPrompt, '')));
  }
  return code;
};

worker.type = 'browser';
worker.webworker = null;

worker.addWebWorker = () => {
  if (worker.webworker === undefined) {
    const workerScript = '(' + String(webWorkerCode) + ')()';
    const workerBlob = new Blob([workerScript], { type: 'application/javascript' });
    const workerScriptUrl = URL.createObjectURL(workerBlob);
    worker.webworker = new Worker(workerScriptUrl);
  }
};

worker.evaluate = async function(code) {
  const htmlPrompt = /^\/\/>\s*html/i;
  if (htmlPrompt.test(code)) return code.replace(htmlPrompt, '');

  const modulePrompt = /^\/\/>\s*module/i;
  if (modulePrompt.test(code)) {
    const script = document.createElement('script');
    script.type = 'module';
    script.textContent = code;
    document.body.appendChild(script);
    return '';
  }

  const cssPrompt = /^\/\/>\s*css/i;
  if (cssPrompt.test(code)) return '<style>' + code.replace(cssPrompt, '') + '</style>';

  const markdownPrompt = /^\/\/>\s*md/i;
  if (markdownPrompt.test(code)) {
    const inputBlock = scrib.currBlock;
    // Access sandbox via window to avoid circular dependency
    window.sandbox.markdownToCells(code.replace(markdownPrompt, ''));
    scrib.getDom('input' + inputBlock).childNodes[0].CodeMirror.setValue('');
    return '';
  }

  const aiPrompt = /^\/\/>/i;
  if (aiPrompt.test(code)) {
    // Access sandboxAI via window to avoid circular dependency
    const aiResponse = await window.sandboxAI.query(code.replace(aiPrompt, ''));
    const inputBlock = scrib.currBlock;
    window.sandbox.markdownToCells(aiResponse.finalReply);
    scrib.getDom('input' + inputBlock).childNodes[0].CodeMirror.setValue('');
    return '';
  }

  if (worker.type === 'browser') {
    try {
      return (0, eval)(code);
    } catch (err) {
      if (/await is only valid in async/.test(err.message)) {
        const asyncCode = (0, eval)('(async function() {' + code + '\n})');
        return await asyncCode();
      } else {
        throw err;
      }
    }
  }

  if (worker.type === 'webworker') {
    if (worker.webworker === undefined) worker.addWebWorker();
    return new Promise((resolve, reject) => {
      worker.webworker.addEventListener('message', e => {
        const response = e.data;
        if (response.action === 'result') resolve(response.data);
        else if (response.action === 'show') scrib.show(response.data);
      });
      worker.webworker.addEventListener('error', e => { console.log(e); reject(e.message); });
      worker.webworker.postMessage({ code });
    });
  }
};

worker.run = async function(_block_id) {
  scrib.currCell = function() { return scrib.getDom('output' + _block_id); };
  scrib.currBlock = _block_id;

  scrib.getDom('run-button' + _block_id).setAttribute('data-tooltip', 'Running the cell');
  scrib.getDom('status' + _block_id).innerHTML = '[*]';
  scrib.getDom('output' + _block_id).innerHTML = '';
  scrib.getDom('run-button' + _block_id).innerHTML = `<svg width="16" height="16" style="animation: spin 1s linear infinite;"><use href="#icon-spinner"></use></svg>`;

  // Access sandbox via window to avoid circular dependency
  const sandbox = window.sandbox;
  const code = sandbox.editors[_block_id].getValue();

  try {
    if (scrib.getDom('cell_type' + _block_id).value === 'code') {
      if (sandbox.statusData.running_embedded) {
        scrib.getDom('result' + _block_id).style.display = 'flex';
        scrib.getDom('status' + _block_id).style.display = 'none';
        scrib.getDom('input' + _block_id).style.display = 'none';
      } else {
        scrib.getDom('result' + _block_id).style.display = 'flex';
        scrib.getDom('status' + _block_id).style.display = 'inline';
        scrib.getDom('output' + _block_id).style.display = 'inline';
        scrib.getDom('input' + _block_id).style.display = 'block';
      }

      const start_time_eval = Date.now();
      scrib.show = (...args) => scrib.showInDom(`output${_block_id}`, ...args);
      show = (...args) => {
        scrib.show('<span style=\'color:orange\'>Warning! show() is being deprecated. Use scrib.show().</span>');
        scrib.show(...args);
      };

      const opt = await worker.evaluate(code);
      if (opt !== undefined) scrib.show(opt);

      const execution_time_ms = Date.now() - start_time_eval;
      sandbox.statusData.block_run += 1;
      const execution_time = execution_time_ms > 1000 ? execution_time_ms / 1000.0 + 's' : execution_time_ms + 'ms';
      scrib.getDom('status' + _block_id).innerHTML = '[' + sandbox.statusData.block_run + ']<br><span style="font-size:8px">' + execution_time + '<span>';
      if (scrib.getDom('output' + _block_id).innerHTML.length === 0 && sandbox.statusData.running_embedded)
        scrib.getDom('result' + _block_id).style.display = 'none';
    } else {
      scrib.getDom('status' + _block_id).innerHTML = '';
      scrib.getDom('output' + _block_id).innerHTML = worker.processHTML(code);
      scrib.getDom('status' + _block_id).style.display = 'none';
      scrib.getDom('input' + _block_id).style.display = 'none';
      scrib.getDom('cell_menu' + _block_id).style.display = 'none';
      scrib.getDom('result' + _block_id).style.display = 'flex';
    }
  } catch (err) {
    console.log(err.stack);
    scrib.getDom('result' + _block_id).style.display = 'flex';
    const errMsg = typeof err === 'string' ? err : err.message;
    scrib.getDom('output' + _block_id).innerHTML += '<p class=\'error\'>' + errMsg + '</p>';
    scrib.getDom('status' + _block_id).innerHTML = '[-]';
  }

  scrib.getDom('run-button' + _block_id).setAttribute('data-tooltip', 'Finished running the cell');
  scrib.getDom('run-button' + _block_id).innerHTML = `<svg width="16" height="16"><use href="#icon-run-button"></use></svg>`;
  setTimeout(() => { scrib.getDom('run-button' + _block_id).setAttribute('data-tooltip', 'Run again'); }, 5000);
};

worker.run_in = function(processor, func, ...parameters) {
  if (scrib.isSandboxed()) scrib.show('May not work in sandbox');
  if (processor === 'web-worker' || processor === 'webworker' || processor === 'ww')
    return worker.runInWW(func, ...parameters);
  else
    return new Promise((resolve, reject) => { resolve(func(...parameters)); });
};

worker.web_workers = [];

worker.runInWW = function(func, ...parameters) {
  const workerScript = '(' + String(webWorkerCode) + ')()';
  const workerBlob = new Blob([workerScript], { type: 'application/javascript' });
  const web_worker = new Worker(URL.createObjectURL(workerBlob));
  worker.web_workers.push(web_worker);
  const functionString = func.toString();
  return new Promise((resolve, reject) => {
    web_worker.addEventListener('message', e => {
      const response = e.data;
      if (response.action === 'result') { web_worker.terminate(); resolve(response.data); }
      else if (response.action === 'show') scrib.show(response.data);
    });
    web_worker.addEventListener('error', e => { console.log(e); web_worker.terminate(); reject(e.message); });
    web_worker.postMessage({ functionString, parameters });
  });
};

worker.terminateAllWebWorkers = function() {
  for (const web_worker of worker.web_workers) web_worker.terminate();
  worker.web_workers.length = 0;
};
