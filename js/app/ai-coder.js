import { scrib } from '../shared/scrib.js';
import { APIWrapper } from './api-wrapper.js';

export const aiConfig = {
  models: {
    'Qwen2.5-Coder-1.5B-Instruct': 'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC',
    'Qwen2.5-Coder-7B-Instruct': 'Qwen2.5-Coder-7B-Instruct-q4f32_1-MLC',
    'Llama-3.2-3B-Instruct': 'Llama-3.2-3B-Instruct-q4f16_1-MLC'
  },
  apis: {
    'Google AI Studio': 'google-ai-studio',
    OpenAI: 'openai',
    Groq: 'groq'
  }
};

window.addEventListener('load', function() {
  const ulElement = scrib.getDom('AI-Models');
  if (!ulElement) return;
  ulElement.innerHTML += '<li><b>AI APIs</b><hr></li>';
  for (const key in aiConfig.apis) {
    if (aiConfig.apis.hasOwnProperty(key)) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.textContent = key;
      a.setAttribute('onclick', `setAIAPI("${aiConfig.apis[key]}")`);
      li.appendChild(a);
      ulElement.appendChild(li);
    }
  }
  ulElement.innerHTML += '<li><b>Local Models</b><hr></li>';
  for (const key in aiConfig.models) {
    if (aiConfig.models.hasOwnProperty(key)) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.textContent = key;
      a.setAttribute('onclick', `loadAI('${aiConfig.models[key]}')`);
      li.appendChild(a);
      ulElement.appendChild(li);
    }
  }
});

export const setAIAPI = function(api) {
  window.preferredAIAPI = api;
  const secretStore = localStorage.getItem('api-keys');
  let statusMsg = '';
  const progressText = document.getElementById('ai-loading-progress-text');
  if (api === 'OpenVino') {
    progressText.style.color = 'green';
    statusMsg = 'Local OpenVino API will be used for AI';
  } else if (!secretStore || !(api in JSON.parse(secretStore))) {
    progressText.style.color = 'red';
    statusMsg = "Missing API Key. Please save it in <a href='/secrets.html' target='_blank'>Secrets</a>";
  } else {
    progressText.style.color = 'green';
    statusMsg = "AI API will be used using the key saved in <a href='/secrets.html' target='_blank'>Secrets</a>";
  }
  const aiContainer = document.getElementById('ai-loading');
  progressText.innerHTML = statusMsg;
  aiContainer.style.display = 'block';
  setTimeout(() => { aiContainer.style.display = 'none'; }, 5000);
  localStorage.setItem('preferredAIAPI', api);
};

export const initializeAIAPI = function() {
  const preferredAIAPI = localStorage.getItem('preferredAIAPI');
  window.preferredAIAPI = preferredAIAPI || null;
};

export const loadAI = async function(model) {
  if (model === 'OpenVino') return setAIAPI('OpenVino');
  const webllm = await import('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.72/lib/index.min.js');
  const progressBar = document.getElementById('ai-loading-progress-bar');
  const progressText = document.getElementById('ai-loading-progress-text');
  const aiContainer = document.getElementById('ai-loading');
  aiContainer.style.display = 'block';
  progressText.textContent = 'Initializing : 0%';
  try {
    const engine = await webllm.CreateMLCEngine(model, {
      initProgressCallback: initProgress => {
        progressBar.value = initProgress.progress;
        progressText.textContent = `Loading AI: ${Math.round(initProgress.progress * 100)}%. It will take time for the first time.`;
      }
    });
    window.llmEngine = engine;
    progressText.style.color = 'green';
    progressText.textContent = 'Model loaded: ' + model;
    setTimeout(() => { aiContainer.style.display = 'none'; }, 5000);
    window.preferredAIAPI = null;
  } catch (err) {
    const errorMessage = typeof err === 'string' ? err : err.message;
    progressText.innerHTML = `<p class='error'>${errorMessage}</p>`;
    setTimeout(() => { aiContainer.style.display = 'none'; }, 5000);
  }
};

export const queryAI = async function(query, code, streaming = true) {
  const nb = await window.get_nb();
  const cleanedContext = extractCodeOnly(nb.cells);
  const specialFunctionsFetch = await fetch('/SPECIAL-FUNCTIONS.md');
  const specialFunctions = await specialFunctionsFetch.text();
  const generalInstructions = `You are a helpful AI assistant for Scribbler - the JavaScript notebook tool. Answer the queries of users. In Scribbler you can use these special functions: ${specialFunctions}. You can also use top-level await in scribbler. \n Give code and explanations in markdown. Keep the code only JavaScrpt in HTML. Give separate cells for HTML and JavaScript. For HTML do not give body, head etc just assume it is in a body. For showing output use scrib.show instead of console.log , also take in context the notebook cells : ${cleanedContext} . Do not assume any other function definitions than what is given in the prompt. Do not give the prompt back in the answer`;
  const prompt = `User query: ${query} \n`;

  if (window.preferredAIAPI) {
    try {
      const secretStore = localStorage.getItem('api-keys');
      let apiKey = null;
      if (window.preferredAIAPI !== 'OpenVino') apiKey = JSON.parse(secretStore)[window.preferredAIAPI];
      return await APIWrapper.call(window.preferredAIAPI, apiKey, { prompt: generalInstructions + '\n' + prompt });
    } catch (err) { throw err.message; }
  } else {
    const messages = [
      { role: 'system', content: generalInstructions },
      { role: 'user', content: prompt }
    ];
    return await window.llmEngine.chat.completions.create({ messages, temperature: 1, stream: streaming, stream_options: { include_usage: true } });
  }
};

function extractCodeOnly(cells) {
  let count = 1;
  return cells
    .filter(cell => cell.type === 'code')
    .map(cell => `Code in Cell ${count++}:\n${cell.code}\n`)
    .join('\n');
}

export const channelInitAI = function() {
  window.addEventListener('message', async event => {
    if (!event.data || !event.data['ai-query']) return;
    const startTime = performance.now();
    const port2 = event.ports[0];
    if (typeof window.llmEngine === 'undefined' && !window.preferredAIAPI) {
      port2.postMessage({ error: 'AI not loaded' });
      return;
    }
    try {
      const chunks = await queryAI(event.data['ai-query'], event.data['markedownNB']);
      let reply = '';
      let tokenCount = 0;
      if (typeof chunks === 'string') {
        reply = chunks;
        tokenCount = reply.split(/\s+/).length;
      } else {
        for await (const chunk of chunks) {
          const content = chunk?.choices?.[0]?.delta?.content || '';
          if (content) { reply += content; tokenCount += content.split(/\s+/).length; port2.postMessage({ chunk: content }); }
        }
      }
      const totalTimeSec = (performance.now() - startTime) / 1000;
      port2.postMessage({ 'final-reply': reply, stats: { totalTimeSec: totalTimeSec.toFixed(2), tokenCount, tokensPerSec: (tokenCount / totalTimeSec).toFixed(2) } });
    } catch (err) {
      port2.postMessage({ error: err.message || String(err) });
    }
  });
};

initializeAIAPI();
