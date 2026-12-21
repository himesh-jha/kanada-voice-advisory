# ಕೃಷಿ ಧ್ವನಿ – Kannada Voice-Based Advisory for Farmers

Course 26IDL18 – Innovation and Design Thinking Lab, Dept. of CSE.

Farmer speaks in Kannada -> speech is converted to text -> query is understood -> advice is returned in simple Kannada (text + audio).

## What is inside

| File | Job |
|---|---|
| `app.py` | Flask server: page, `/api/advise`, `/api/tts`, `/api/stats` |
| `advisor.py` | Understands the question (crop, intent, district) and builds the answer |
| `data/knowledge.json` | Crop advice, schemes, helpline, districts (Kannada + English) |
| `templates/index.html` | The page |
| `static/css/style.css` | Styling |
| `static/js/background.js` | Animated sunset field background |
| `static/js/app.js` | Microphone, calling the server, typing effect, audio |
| `render.yaml`, `requirements.txt` | Render deployment |

## Deploy: GitHub then Render (no local run needed)

1. Unzip. Create a new empty repo on GitHub (for example `kannada-voice-advisory`).
2. In the repo click **Add file > Upload files**, drag in **everything inside** the unzipped folder (`app.py` must sit at the top level of the repo, not inside a sub-folder), then **Commit changes**.
3. On https://render.com click **New + > Web Service**, connect GitHub and choose the repo.
4. Use these settings (Render reads them from `render.yaml` if you choose Blueprint instead):
   - Runtime: **Python 3**
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --timeout 60`
   - Instance type: **Free**
   - Environment variable: `PYTHON_VERSION` = `3.11.9`
5. Click **Create Web Service**. After 2 to 4 minutes you get a link like `https://kannada-voice-advisory.onrender.com`.
6. Open it in **Google Chrome** (voice input uses Chrome's Kannada speech recognition) and allow the microphone.

The free plan sleeps after inactivity, so the first open can take about 50 seconds. Open it once before your demo.

## Optional: AI answers for unknown questions

In Render > Environment add `ANTHROPIC_API_KEY`. Questions the rules cannot match are then answered by an AI model in simple Kannada. Without a key the app still works using the built-in knowledge base.

## Honest limits (say these in your review)

- Speech recognition is done by the browser (Chrome, internet needed). Accuracy depends on it.
- Weather is live from Open-Meteo. **Market prices are sample demo data**; to make them real, connect Agmarknet/APMC data in `price_answer()` in `advisor.py`.
- Advice is general and from a small built-in base of 6 crops. It does not replace agriculture officers.
- Only the intent and crop of each question are stored (never the spoken text).

## Add a new crop

Copy one block in `data/knowledge.json` under `"crops"`, change the keywords and the Kannada and English text. No code change needed.
