import { scrib } from '../shared/scrib.js';

export const sandboxAI = {};

sandboxAI.query = function(query) {
  function extractCode(input) {
    const regex = /```javascript([\s\S]*?)(?:(?=```)|$)/g;
    const codeBlocks = [];
    let match;
    while ((match = regex.exec(input)) !== null) {
      const code = match[1].trim();
      if (code) codeBlocks.push(code);
    }
    return codeBlocks.map(code => `${code}`).join('\n\n');
  }

  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const port1 = channel.port1;
    const port2 = channel.port2;
    const input_dom = scrib.getDom('input' + scrib.currBlock);
    const codemirror = input_dom.childNodes[0].CodeMirror;

    const chunks = [];
    let reply = '';

    port2.onmessage = event => {
      if (event.data && event.data.hasOwnProperty('final-reply')) {
        chunks.push(event.data.chunk);
        resolve({ chunks, finalReply: event.data['final-reply'] });
      } else if (event.data && event.data.hasOwnProperty('chunk')) {
        chunks.push(event.data.chunk);
        reply += event.data.chunk;
        scrib.currCell().innerHTML = marked.parse(reply);
      } else if (event.data && event.data.hasOwnProperty('error')) {
        reject(new Error(event.data.error));
      }
    };

    port2.onmessageerror = event => { console.error(event.data); reject(new Error(event.data)); };

    // Access sandbox via window to avoid circular dependency
    const markedownNB = window.sandbox.getMarkdownNB();
    window.parent.postMessage({ 'ai-query': query, markedownNB }, '*', [port1]);
  });
};
