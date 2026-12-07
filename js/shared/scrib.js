export const scrib = {};
scrib.MAX_LENGTH_TO_SHOW = 10000;
scrib.TIMEOUT_FOR_BLOCKING_CALLS = 5000;

scrib.blankNB = {
  metadata: {
    name: 'Scribbler Notebook',
    language_info: { name: 'JavaScipt', version: '8.0' }
  },
  jsnbversion: 'v0.1',
  cells: [],
  source: 'https://github.com/gopi-suvanam/scribbler',
  run_on_load: false
};

scrib.markdownToJSNB = function(markdown, blankNB) {
  const languageMap = { html: 'html', markdown: 'md', javascript: '', js: '' };
  blankNB = blankNB || {};
  const cells = [];
  const lines = markdown.split('\n');
  let currentSection = '';
  let currentType = 'doc';
  let currentLang = '';

  lines.forEach(line => {
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      if (currentType === 'code') {
        cells.push({ code: currentSection, type: 'code', status: '', output: '' });
        currentSection = '';
        currentType = 'doc';
        currentLang = '';
      } else {
        const output = marked.parse(currentSection);
        if (currentSection.trim()) {
          cells.push({ code: currentSection, type: 'html', status: '', output });
        }
        if (lang in languageMap) currentLang = languageMap[lang];
        else currentLang = lang;
        currentSection = currentLang ? '//>' + currentLang : '';
        currentType = 'code';
      }
    } else {
      currentSection += (currentSection ? '\n' : '') + line;
    }
  });

  if (currentSection.trim()) {
    let output = '';
    if (currentType === 'doc') output = marked.parse(currentSection);
    cells.push({ code: currentSection, type: currentType === 'doc' ? 'html' : 'code', status: '', output });
  }

  blankNB.cells = cells;
  return blankNB;
};

scrib.jsToJSNB = function(code, blankNB) {
  blankNB = blankNB || {};
  const cells = [];
  cells.push({ code, type: 'code', output: '', status: '' });
  blankNB.cells = cells;
  return blankNB;
};

scrib.isInIFrame = function() {
  try { return window.self !== window.top; } catch (e) { return true; }
};

scrib.getSecret = function(name) {
  if (scrib.isSandboxed()) throw 'The code is sandboxed. Please take it out of sandbox';
  const secretStore = localStorage.getItem('secrets');
  if (secretStore) return JSON.parse(secretStore)[name];
};

scrib.inputText = function() {
  return new Promise(resolve => {
    const inputElement = document.createElement('input');
    inputElement.type = 'text';
    inputElement.addEventListener('keypress', event => {
      if (event.key === 'Enter') {
        resolve(inputElement.value);
        inputElement.setAttribute('readonly', true);
      }
    });
    scrib.currCell().appendChild(inputElement);
    inputElement.focus();
  });
};

scrib.error = message => { scrib.show('<p class=\'red\'>' + message + '</p>'); };

scrib.showInDom = function(output, ...objs) {
  let to_show = '';
  for (let i = 0; i < objs.length; i++) {
    const obj = objs[i];
    if (typeof obj === 'object') to_show += JSON.stringify(obj, undefined, 2) + ' ';
    else to_show += String(obj) + ' ';
  }
  if (to_show.length < scrib.MAX_LENGTH_TO_SHOW)
    document.getElementById(output).innerHTML += to_show;
  else
    document.getElementById(output).innerHTML += '<p class=\'error\'>Object too large to show.</p>';
  if (to_show.length > 0) document.getElementById(output).innerHTML += '<br>';
};

scrib.getDom = x => document.getElementById(x);

scrib.loadScript = function(url, async) {
  if (async === undefined) async = true;
  if (async) {
    if (document.head) {
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load script from ${url}. Check logs.`));
        document.head.appendChild(script);
      });
    } else {
      throw 'Asynchronous mode works only in the browser.';
    }
  } else {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.send();
    if (xhr.status === 200) return eval(xhr.responseText);
    else throw 'Error fetching script. Status:' + xhr.status;
  }
};

scrib.loadCSS = function(css) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = css;
  document.head.appendChild(link);
};

scrib.reloadScript = function(url, async) {
  if (url.includes('?')) url = url + '&' + (Math.random() + 1).toString(36).substring(7);
  else url = url + '?' + (Math.random() + 1).toString(36).substring(7);
  return scrib.loadScript(url, async);
};

scrib.waitForDom = function(id) {
  return new Promise(resolve => {
    if (scrib.getDom(id)) return resolve(scrib.getDom(id));
    const observer = new MutationObserver(() => {
      if (scrib.getDom(id)) { resolve(scrib.getDom(id)); observer.disconnect(); }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
};

scrib.downloadString = function(str, exportName, char_set) {
  const blob = new Blob([str], { type: 'text/plain' });
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.href = URL.createObjectURL(blob);
  downloadAnchorNode.setAttribute('download', exportName);
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
};

scrib.readFile = async function(url) {
  const response = await fetch(url);
  return await response.text();
};

scrib.isSandboxed = function() {
  if (document.domain === '') return true;
  if (document.domain === undefined) return true;
  if (document.domain === null) return true;
  if (document.domain.length === 0) return true;
  return false;
};

scrib.uploadFile = async function(type) {
  const file_loader = document.createElement('input');
  const file_id = (Math.random() + 1).toString(36).substring(7);
  file_loader.id = file_id;
  file_loader.type = 'file';
  file_loader.style.display = 'none';
  document.body.appendChild(file_loader);
  await scrib.waitForDom(file_id);
  const x = await new Promise(resolve => {
    scrib.getDom(file_id).addEventListener('change', event => {
      const fr = new FileReader();
      fr.onload = async function(event) {
        const content = event.target.result;
        scrib.getDom(file_id).remove();
        resolve(content);
      };
      if (type === 'text' || type === undefined || type === null)
        fr.readAsText(scrib.getDom(file_id).files[0]);
      else if (type === 'buffer')
        fr.readAsArrayBuffer(scrib.getDom(file_id).files[0]);
    });
    scrib.getDom(file_id).click();
  });
  return x;
};

scrib.copyText = textId => {
  const text = document.getElementById(textId).innerText;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand('copy');
  document.body.removeChild(textarea);
};

scrib.nbToJS = nb => {
  let js = nb.cells.filter(x => x.type === 'code').map(x => x.code);
  js = js.join('\n/*---------*/\n');
  js = '/*Generated by JSNB: https://github.com/gopi-suvanam/jsnb*/\n\n' + js;
  return js;
};

scrib.getFileFromUrl = async url => {
  let nb = '';
  if (url.length > 1) {
    if (url.split(':')[0].trim() === 'github') {
      const link = url.split(':')[1].trim();
      let components = link.split('/');
      const user = components.shift();
      const repo = components.shift();
      const path = components.join('/');
      scrib.getDom('user').value = user;
      scrib.getDom('repo').value = repo;
      scrib.getDom('path').value = path;
      scrib.getDom('git-stars').src = `https://ghbtns.com/github-btn.html?user=${user}&repo=${repo}&type=star&count=true&size=small`;
      url = `https://raw.githubusercontent.com/${user}/${repo}/HEAD/${path}`;
      const response = await fetch(url);
      nb = await response.json();
    } else if (url.split(':')[0].trim() === 'local') {
      if (scrib.isSandboxed()) throw 'The code is sandboxed. Please take it out of sandbox';
      nb = await window.parent.getFileById(url.split(':')[1].trim());
      nb = nb.nb;
    } else {
      const response = await fetch(url);
      nb = await response.json();
    }
  }
  return nb;
};

scrib.runNBFromUrl = async url => {
  const nb = await scrib.getFileFromUrl(url);
  const js = scrib.nbToJS(nb);
  eval(js);
};

export const parse_response = async response => {
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json() : await response.text();
  if (!response.ok) {
    const error = (data && data.message) || response.status;
    return Promise.reject(error);
  }
  return data;
};

export function insert_after(el0, el1) {
  try {
    el0.after(el1);
  } catch (err) {
    try {
      console.log(err.message);
      el0.parentNode.insertBefore(el1, el0.nextSibling);
    } catch (err2) {
      console.log(err2.message);
      el0.parentNode.appendChild(el1);
    }
  }
}

// Expose on window for user-eval'd code in sandbox
window.scrib = scrib;
