
/***** Chatbot AI Query Logic *****/
async function queryAIChatbot(userMessage) {
  const specialFunctionsFetch = await fetch("/SPECIAL-FUNCTIONS.md");
  const specialFunctions = await specialFunctionsFetch.text();

  // Determine if the user wants code
  const wantsCode = /code|javascript|html|function|snippet|example/i.test(userMessage);

  let instructions = `You are a helpful AI assistant.
Answer the user's questions clearly and concisely.
Do NOT include Markdown, HTML, or special functions unless the user explicitly asks for code or to use special functions.
Provide plain text answers by default.`;

  if (wantsCode) {
    instructions += `\nIf code is requested, you may use these special functions if applicable: ${specialFunctions}.
Provide only the requested code (JS, HTML, or both), without <body> or <script> tags.
Do not include any explanations unless specifically asked.`;
  }

  const prompt = `User query: ${userMessage}`;

  // Use API or local model
  if (window.preferredAIAPI) {
    try {
      const secretStore = localStorage.getItem('api-keys');
      let apiKey = null;
      if (window.preferredAIAPI !== 'OpenVino' && window.preferredAIAPI !== 'ollama') {
        apiKey = JSON.parse(secretStore)[window.preferredAIAPI];
      }

      const response = await APIWrapper.call(window.preferredAIAPI, apiKey, {
        prompt: instructions + "\n" + prompt
      });

      if(typeof response === 'string') return response;
      // Collect streamed chunks
      let text = '';
      for await (const chunk of response) {
        text += chunk?.choices?.[0]?.delta?.content || '';
      }
      return text;
    } catch (err) {
      throw new Error(err.message || "Failed to query AI API.");
    }
  } else if (window.llmEngine) {
    const messages = [
      { role: "system", content: instructions },
      { role: "user", content: prompt },
    ];

    const chunks = await llmEngine.chat.completions.create({
      messages,
      temperature: 1,
      stream: false
    });

    let finalReply = "";
    if (typeof chunks === "string") {
      finalReply = chunks;
    } else {
      for (const chunk of chunks.choices || []) {
        finalReply += chunk.delta?.content || "";
      }
    }

    return finalReply;
  } else {
    throw new Error("No AI model loaded. Please select a model or API.");
  }
}

/***** Chatbot UI Integration *****/
function initChatbot() {
  const widget = document.getElementById("ai-chat-widget");
  const toggleBtn = document.getElementById("ai-chat-toggle");
  const chatWindow = document.getElementById("ai-chat-window");
  const minimizeBtn = document.getElementById("ai-chat-minimize");
  const sendBtn = document.getElementById("ai-chat-send");
  const inputField = document.getElementById("ai-chat-input");
  const messagesDiv = document.getElementById("ai-chat-messages");
  const expandBtn = document.getElementById("ai-chat-expand");

  if (!widget || !toggleBtn || !chatWindow || !minimizeBtn || !sendBtn || !inputField || !messagesDiv || !expandBtn) {
    setTimeout(initChatbot, 200);
    return;
  }

  // Restore from minimized state
  toggleBtn.addEventListener("click", () => {
    widget.classList.remove("is-minimized");
  });

  // Minimize: hide the chat, show the toggle button
  minimizeBtn.addEventListener("click", () => {
    chatWindow.classList.remove("fullscreen");
    widget.classList.add("is-minimized");
  });

  expandBtn.addEventListener("click", () => chatWindow.classList.toggle("fullscreen"));

  sendBtn.addEventListener("click", sendMessage);
  inputField.addEventListener("keypress", (e) => { if (e.key === "Enter") sendMessage(); });
}

function extractCodeOnly(nb) {
    let count = 1;
    return nb
        .filter(cell => cell.type === 'code')
        .map(cell => {
            const result = `Code in Cell ${count}:\n${cell.code}\n`;
            count++;
            return result;
        })
        .join('\n');
}


async function sendMessage() {
  const inputField = document.getElementById("ai-chat-input");
  const messagesDiv = document.getElementById("ai-chat-messages");
  let nb=await get_nb();
  const cleanedContext=extractCodeOnly(nb.cells)
  const message = inputField.value.trim();
  if (!message) return;

  // --- User message ---
  const userMsg = document.createElement("div");
  userMsg.className = "chat-message user-message";
  userMsg.textContent = message;
  messagesDiv.appendChild(userMsg);
  inputField.value = "";

  // --- Bot loader ---
  const botMsg = document.createElement("div");
  botMsg.className = "chat-message bot-message";
  botMsg.innerHTML = `<span class="loader"></span>`;
  messagesDiv.appendChild(botMsg);

  try {
    if (!window.preferredAIAPI && !window.llmEngine) {
      throw new Error("AI not initialized. Please select a model or API.");
    }

    // --- Grab code from current active cell only ---
    let cellCode = "";
    const activeCell = document.querySelector('[id^="input"]');
    if (activeCell) {
      const codeElement = activeCell.querySelector("textarea, .cell-code");
      if (codeElement) {
        cellCode = codeElement.value || codeElement.textContent;
      }
    }

    // --- Prepare AI prompt ---
    let fullPrompt = "The following code is in the current notebook cell:\n" +
                     (cellCode || "[No code detected]")+
                     " all other cell have the code :\n"+
                     (cleanedContext||"[No code detected]")+
                     "\n\nDeveloper question: " + message +
                     "\nPlease provide a clear answer or code modification.";

    const reply = await queryAIChatbot(fullPrompt);

    // --- Format AI code output if needed ---
    const isCode = /```[\s\S]*```/.test(reply) || /<\w+>/.test(reply);
    if (isCode) {
      const pre = document.createElement("pre");
      pre.className = "chat-code";
      pre.textContent = reply.replace(/```/g, "");
      botMsg.innerHTML = "";
      botMsg.appendChild(pre);
    } else {
      botMsg.textContent = reply;
    }

  } catch (err) {
    botMsg.textContent = err.message || "Something went wrong. Check your API/model.";
  }

  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}


// Init now if the document is already parsed: this file is loaded from a script
// tag that index.html inserts at runtime, and a dynamically inserted script does
// not delay DOMContentLoaded, so a DOMContentLoaded listener registered here can
// miss the event entirely and the widget then never binds its handlers.
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initChatbot);
} else {
  initChatbot();
}
