export const APIWrapper = {};

APIWrapper.providers = {
  'google-ai-studio': {
    url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
    model: 'gemini-3.5-flash-lite',
    authType: 'query',
    requestFormat: 'google',
    responseFormat: 'google'
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-3.5-turbo',
    authType: 'bearer',
    requestFormat: 'openai',
    responseFormat: 'openai'
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    authType: 'bearer',
    requestFormat: 'openai',
    responseFormat: 'openai'
  }
};

APIWrapper.formatRequest = {
  google: (prompt) => ({ contents: [{ parts: [{ text: prompt }] }] }),
  openai: (prompt, config) => ({
    model: config.model,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 2000,
    temperature: 0.7
  })
};

APIWrapper.parseResponse = {
  google: result => {
    if ('error' in result) return result.error.message;
    return result.candidates[0].content.parts.map(p => p.text).join('\n');
  },
  openai: result => {
    if ('error' in result) return result.error.message;
    return result.choices[0].message.content;
  }
};

APIWrapper.call = async function(source, key, params) {
  if (source === 'OpenVino') {
    const response = await fetch('http://localhost:5000/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    const result = await response.json();
    if ('error' in result) throw 'No response';
    return result[0].generated_text;
  }

  const config = APIWrapper.providers[source];
  if (!config) throw `API provider "${source}" not implemented`;
  if (typeof key === 'undefined') throw `Couldn't find the ${source} API key`;

  let url = config.url;
  const headers = { 'Content-Type': 'application/json' };

  if (config.authType === 'query') url += `?key=${key}`;
  else if (config.authType === 'bearer') headers.Authorization = `Bearer ${key}`;

  const data = APIWrapper.formatRequest[config.requestFormat](params.prompt, config);
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(data) });
  const result = await response.json();
  return APIWrapper.parseResponse[config.responseFormat](result);
};
