import { DEFAULT_SAMPLE_TEXT, VOICE_PRESETS } from './emotionEngine';

export function generateStandaloneHtml(currentApiKey?: string): string {
  const safeInitialKey =
    currentApiKey && currentApiKey.trim() && currentApiKey.trim() !== 'PASTE_YOUR_KEY_HERE'
      ? currentApiKey.trim().replace(/"/g, '\\"')
      : 'PASTE_YOUR_KEY_HERE';

  const presetsJson = JSON.stringify(
    VOICE_PRESETS.map((p) => ({
      id: p.id,
      title: p.title,
      banglaTitle: p.banglaTitle,
      text: p.text,
      recommendedGender: p.recommendedGender,
    }))
  );

  const closingScriptTag = '</scr' + 'ipt>';

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Entire Creator - Bangla Voice & Video Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
  <style>
    :root { --bg: #0b0d11; --surface: #151922; --surface-2: #1c2230; --border: rgba(255,255,255,0.09); --text: #f1f5f9; --muted: #94a3b8; --emerald: #10b981; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Hind Siliguri', sans-serif; background: var(--bg); color: var(--text); line-height: 1.55; min-height: 100vh; }
    .container { max-width: 1120px; margin: 0 auto; padding: 20px 16px 48px; }
    header { border-bottom: 1px solid var(--border); padding: 16px 0; margin-bottom: 24px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .brand { font-size: 1.35rem; font-weight: 700; }
    .brand span { color: var(--emerald); }
    .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 20px; margin-bottom: 20px; }
    textarea, input { width: 100%; background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 12px; padding: 12px 14px; font-family: inherit; font-size: 1rem; }
    textarea { min-height: 155px; font-size: 1.15rem; }
    button { font-family: inherit; cursor: pointer; border-radius: 12px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text); padding: 12px 16px; font-weight: 600; }
    .btn-play { background: var(--emerald); color: #04130d; border-color: var(--emerald); }
    footer { text-align: center; padding: 28px 12px 12px; border-top: 1px solid var(--border); color: var(--muted); }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="brand">Entire <span>Creator</span></div>
      <div id="engineLabel">Engine: Free Web Speech API (bn-BD)</div>
    </header>
    <section class="panel">
      <label for="apiKeyInput">API KEY (Google Cloud Text-to-Speech)</label>
      <input id="apiKeyInput" type="password" placeholder="PASTE_YOUR_KEY_HERE" />
    </section>
    <section class="panel">
      <textarea id="textInput">${DEFAULT_SAMPLE_TEXT}</textarea>
      <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;">
        <button id="playBtn" class="btn-play">PLAY</button>
        <button id="stopBtn">STOP</button>
        <button id="clearBtn">CLEAR</button>
      </div>
    </section>
    <footer>Made in "Entirebazar" Team ,Dhaka Bangladesh</footer>
  </div>
  <script>
    const API_KEY = "${safeInitialKey}";
    const PRESETS = ${presetsJson};
    const textInput = document.getElementById('textInput');
    document.getElementById('playBtn').onclick = () => {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(textInput.value);
      u.lang = 'bn-BD';
      window.speechSynthesis.speak(u);
    };
    document.getElementById('stopBtn').onclick = () => window.speechSynthesis.cancel();
    document.getElementById('clearBtn').onclick = () => { window.speechSynthesis.cancel(); textInput.value = ''; };
  ${closingScriptTag}
</body>
</html>`;
}
