import io
import os
import sqlite3
import tempfile
from datetime import datetime

from flask import Flask, jsonify, render_template, request, send_file

from advisor import DISTRICTS, advise

app = Flask(__name__)

DB_PATH = os.environ.get("DB_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "queries.db"))


def db():
    try:
        conn = sqlite3.connect(DB_PATH)
    except sqlite3.OperationalError:
        conn = sqlite3.connect(os.path.join(tempfile.gettempdir(), "queries.db"))
    conn.execute(
        "CREATE TABLE IF NOT EXISTS queries (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, intent TEXT, crop TEXT)"
    )
    return conn


def log_query(intent, crop):
    try:
        with db() as conn:
            conn.execute("INSERT INTO queries (ts, intent, crop) VALUES (?, ?, ?)", (datetime.utcnow().isoformat(), intent, crop))
    except Exception:
        pass  # logging must never break the app


@app.get("/")
def index():
    return render_template("index.html", districts=list(DISTRICTS.values()))


@app.post("/api/advise")
def api_advise():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()[:300]
    if not text:
        return jsonify({"error": "empty"}), 400
    result = advise(text, data.get("district", "bengaluru"))
    log_query(result["intent"], result["crop"])  # we store only intent and crop, never the spoken text
    return jsonify(result)


@app.post("/api/tts")
def api_tts():
    """Kannada text-to-speech using gTTS. Browser falls back to its own voice if this fails."""
    text = ((request.get_json(silent=True) or {}).get("text") or "").strip()[:600]
    if not text:
        return jsonify({"error": "empty"}), 400
    try:
        from gtts import gTTS

        buf = io.BytesIO()
        gTTS(text=text, lang="kn").write_to_fp(buf)
        buf.seek(0)
        return send_file(buf, mimetype="audio/mpeg")
    except Exception:
        return jsonify({"error": "tts_unavailable"}), 503


@app.get("/api/stats")
def api_stats():
    try:
        with db() as conn:
            total = conn.execute("SELECT COUNT(*) FROM queries").fetchone()[0]
            rows = conn.execute("SELECT intent, COUNT(*) FROM queries GROUP BY intent ORDER BY 2 DESC").fetchall()
        return jsonify({"total": total, "by_intent": {r[0]: r[1] for r in rows}})
    except Exception:
        return jsonify({"total": 0, "by_intent": {}})


@app.get("/health")
def health():
    return "ok"


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=True)
