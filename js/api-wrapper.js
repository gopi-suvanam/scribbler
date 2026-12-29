APIWrapper={};

// API Provider Configurations
APIWrapper.providers = {
	'google-ai-studio': {
		url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent',
		model: 'gemini-3.5-flash-lite',
		authType: 'query', // API key in query parameter
		requestFormat: 'google',
		responseFormat: 'google'
	},
	'openai': {
		url: 'https://api.openai.com/v1/chat/completions',
		model: 'gpt-3.5-turbo',
		authType: 'bearer',
		requestFormat: 'openai',
		responseFormat: 'openai'
	},
	'groq': {
		url: 'https://api.groq.com/openai/v1/chat/completions',
		model: 'llama-3.3-70b-versatile',
		authType: 'bearer',
		requestFormat: 'openai',
		responseFormat: 'openai'
	},
	
};

// Request formatters
APIWrapper.formatRequest = {
	google: (prompt, config) => ({
		contents: [{
			parts: [{ text: prompt }]
		}]
	}),
	openai: (prompt, config) => ({
		model: config.model,
		messages: [{
			role: "user",
			content: prompt
		}],
		max_tokens: 2000,
		temperature: 0.7
	})
};

// Response parsers
APIWrapper.parseResponse = {
	google: (result) => {
		if("error" in result) return result.error.message;
		return result.candidates[0].content.parts.map(part=>part.text).join("\n");
	},
	openai: (result) => {
		if("error" in result) return result.error.message;
		return result.choices[0].message.content;
	}
};

APIWrapper.call = async function(source, key, params) {
	// Local AI via Ollama
	if(source === 'ollama') {
		// Auto-detect first available model (cached after first lookup)
		if(!APIWrapper._ollamaModel) {
			try {
				const tagsResp = await fetch('http://localhost:11434/api/tags');
				const tags = await tagsResp.json();
				if(tags.models && tags.models.length > 0) APIWrapper._ollamaModel = tags.models[0].name;
			} catch(e) { throw new Error('Local AI not reachable. Is Ollama running?'); }
			if(!APIWrapper._ollamaModel) throw new Error('No models loaded in local AI.');
		}
		const model = APIWrapper._ollamaModel;

		const response = await fetch('http://localhost:11434/v1/chat/completions', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ model, stream: true, messages: [{ role: 'user', content: params.prompt }] })
		});
		if(!response.ok) throw new Error('Local AI error: ' + response.status);

		async function* streamOllama() {
			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = '';
			while(true) {
				const { done, value } = await reader.read();
				if(done) break;
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split('\n');
				buffer = lines.pop();
				for(const line of lines) {
					if(!line.startsWith('data: ')) continue;
					const data = line.slice(6).trim();
					if(data === '[DONE]') return;
					try { yield JSON.parse(data); } catch(e) {}
				}
			}
		}
		return streamOllama();
	}

	// Handle special cases (non-standard APIs)
	if(source === 'OpenVino') {
		const url = 'http://localhost:5000/generate';
		const response = await fetch(url, {
		    method: 'POST',
		    headers: { 'Content-Type': 'application/json' },
		    body: JSON.stringify(params)
		});
		const result = await response.json();
		if("error" in result) throw "No response";
		return result[0]['generated_text'];
	}
	
	// Get provider configuration
	const config = APIWrapper.providers[source];
	if (!config) {
		throw(`API provider "${source}" not implemented`);
	}
	
	// Validate API key
	if(typeof(key) === 'undefined') {
		throw(`Couldn't find the ${source} API key`);
	}
	
	// Prepare URL and headers
	let url = config.url;
	let headers = { 'Content-Type': 'application/json' };
	
	// Handle authentication
	if (config.authType === 'query') {
		url += `?key=${key}`;
	} else if (config.authType === 'bearer') {
		headers['Authorization'] = `Bearer ${key}`;
	}
	
	// Format request data
	const requestFormatter = APIWrapper.formatRequest[config.requestFormat];
	const data = requestFormatter(params.prompt, config);
	
	// Make API call
	const response = await fetch(url, {
		method: 'POST',
		headers: headers,
		body: JSON.stringify(data)
	});
	
	// Parse response
	const result = await response.json();
	const responseParser = APIWrapper.parseResponse[config.responseFormat];
	return responseParser(result);
};