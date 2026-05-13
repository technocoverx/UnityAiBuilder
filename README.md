# Unity AI Builder Render Server

Small Node.js API server for hosting an online AI endpoint on Render and calling it from Unity.

## Files

- `server.js` - Express server with health and AI generation endpoints.
- `package.json` - Node dependencies and Render start command.
- `.env.example` - Environment variable template.

## Render Setup

1. Create a new Render Web Service.
2. Connect this GitHub repo.
3. Set the runtime to Node.
4. Use these commands:

```bash
npm install
npm start
```

5. Add environment variables in Render:

```bash
OPENAI_API_KEY=sk-your-openai-api-key-here
OPENAI_MODEL=gpt-4.1-mini
CORS_ORIGIN=*
NODE_ENV=production
```

Render automatically sets `PORT`, so you normally do not need to configure it.

## Endpoints

### Health

```http
GET /health
```

Example response:

```json
{
  "ok": true,
  "service": "unity-ai-builder-server",
  "model": "gpt-4.1-mini",
  "timestamp": "2026-05-13T00:00:00.000Z"
}
```

### Generate AI Text

```http
POST /api/generate
Content-Type: application/json
```

Example body:

```json
{
  "prompt": "Write one friendly NPC greeting for a schoolhouse game.",
  "max_output_tokens": 120
}
```

Example response:

```json
{
  "text": "Hello there! Keep your hall pass handy and your curiosity sharper.",
  "id": "resp_...",
  "model": "gpt-4.1-mini",
  "usage": {}
}
```

You can also send chat-style messages:

```json
{
  "system": "You write short dialogue for a Unity game.",
  "messages": [
    {
      "role": "user",
      "content": "Create a warning line for a principal character."
    }
  ]
}
```

## Unity Request Example

```csharp
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

public class AiRequestExample : MonoBehaviour
{
    [SerializeField] private string serverUrl = "https://your-render-service.onrender.com/api/generate";

    public IEnumerator GenerateText(string prompt)
    {
        string json = "{\"prompt\":\"" + EscapeJson(prompt) + "\",\"max_output_tokens\":120}";

        using UnityWebRequest request = new UnityWebRequest(serverUrl, "POST");
        byte[] bodyRaw = Encoding.UTF8.GetBytes(json);
        request.uploadHandler = new UploadHandlerRaw(bodyRaw);
        request.downloadHandler = new DownloadHandlerBuffer();
        request.SetRequestHeader("Content-Type", "application/json");

        yield return request.SendWebRequest();

        if (request.result != UnityWebRequest.Result.Success)
        {
            Debug.LogError(request.error + ": " + request.downloadHandler.text);
            yield break;
        }

        Debug.Log(request.downloadHandler.text);
    }

    private static string EscapeJson(string value)
    {
        return value.Replace("\\", "\\\\").Replace("\"", "\\\"");
    }
}
```

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Then test:

```bash
curl http://localhost:10000/health
curl -X POST http://localhost:10000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Say hello from Unity.","max_output_tokens":50}'
```
