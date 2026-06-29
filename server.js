const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const port = 3000;
const publicDir = __dirname;
const apiKey = process.env.GEMINI_API_KEY;
const geminiModels = ["gemini-3.5-flash", "gemini-3.1-flash-lite"];

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const server = http.createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/api/reflection") {
    await handleReflectionRequest(request, response);
    return;
  }

  if (request.method === "GET" && request.url === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      hasGeminiApiKey: Boolean(apiKey),
    });
    return;
  }

  if (request.method === "GET") {
    serveStaticFile(request, response);
    return;
  }

  sendJson(response, 405, { error: "Method Not Allowed" });
});

server.listen(port, () => {
  console.log(`Study Reflection app: http://localhost:${port}`);
});

async function handleReflectionRequest(request, response) {
  if (!apiKey) {
    sendJson(response, 500, {
      error: "GEMINI_API_KEY is not set.",
      message:
        "Gemini APIキーが設定されていません。PowerShellで $env:GEMINI_API_KEY=\"あなたのAPIキー\" を実行してから node server.js を起動してください。",
    });
    return;
  }

  try {
    const body = await readRequestBody(request);
    const { prompt } = JSON.parse(body);

    if (!prompt) {
      sendJson(response, 400, {
        error: "prompt is required.",
        message: "振り返り用の文章が空です。学習記録を追加してから実行してください。",
      });
      return;
    }

    const result = await requestGeminiWithFallback(prompt);

    if (!result.ok) {
      console.error("Gemini API error:", result.errorText);
      sendJson(response, 502, {
        error: "Gemini API request failed.",
        message: createGeminiErrorMessage(result.errorText),
        detail: result.errorText,
      });
      return;
    }

    sendJson(response, 200, {
      text: result.text,
      model: result.model,
    });
  } catch (error) {
    sendJson(response, 500, {
      error: "Server error.",
      detail: error.message,
    });
  }
}

async function requestGeminiWithFallback(prompt) {
  let lastErrorText = "";

  for (const model of geminiModels) {
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          model,
          input: prompt,
          generation_config: {
            temperature: 0.7,
            thinking_level: "low",
          },
        }),
      },
    );

    if (geminiResponse.ok) {
      const data = await geminiResponse.json();
      return {
        ok: true,
        model,
        text: extractGeminiText(data),
      };
    }

    lastErrorText = await geminiResponse.text();
    console.error(`Gemini API error with ${model}:`, lastErrorText);

    if (!isTemporaryHighDemandError(lastErrorText)) {
      break;
    }
  }

  return {
    ok: false,
    errorText: lastErrorText,
  };
}

function isTemporaryHighDemandError(errorText) {
  return errorText.toLowerCase().includes("high demand");
}

function serveStaticFile(request, response) {
  const requestedPath = request.url === "/" ? "/index.html" : request.url;
  const safePath = path.normalize(decodeURIComponent(requestedPath)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(publicDir, safePath);

  if (!filePath.startsWith(publicDir)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(404);
      response.end("Not Found");
      return;
    }

    const extension = path.extname(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extension] ?? "application/octet-stream",
    });
    response.end(content);
  });
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
    });

    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

function extractGeminiText(data) {
  if (typeof data.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }

  const textBlocks = [];

  for (const step of data.steps ?? []) {
    for (const part of step.content ?? []) {
      if (part.type === "text" && part.text) {
        textBlocks.push(part.text);
      }
    }
  }

  return textBlocks.join("\n").trim() || "振り返りを作成できませんでした。";
}

function createGeminiErrorMessage(errorText) {
  try {
    const parsed = JSON.parse(errorText);
    const geminiMessage = parsed?.error?.message;

    if (geminiMessage) {
      return `Gemini APIエラー：${geminiMessage}`;
    }
  } catch {
    // JSONではないエラー本文の場合は、そのまま下の汎用文を返します。
  }

  return "Gemini APIとの通信に失敗しました。PowerShell側に表示された Gemini API error の内容を確認してください。";
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(data));
}
