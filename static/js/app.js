(() => {
  const $ = (id) => document.getElementById(id);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let rec = null, listening = false, audio = null, lastKn = "", typing = 0, finalText = "";

  const mic = $("mic"), statusEl = $("status"), q = $("q");

  const setStatus = (t) => (statusEl.textContent = t);

  // ---------- voice input (Kannada) ----------
  function startListening() {
    if (!SR) {
      setStatus("ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಇಲ್ಲ. Chrome ಬಳಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.");
      return;
    }
    stopAudio();
    finalText = "";
    rec = new SR();
    rec.lang = "kn-IN";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onstart = () => {
      listening = true;
      mic.classList.add("listening");
      mic.setAttribute("aria-pressed", "true");
      setStatus("ಕೇಳುತ್ತಿದ್ದೇನೆ… ಮಾತನಾಡಿ");
    };
    rec.onresult = (e) => {
      let txt = "";
      for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
      finalText = txt.trim();
      q.value = finalText;
    };
    rec.onerror = (e) => {
      const m = {
        "not-allowed": "ಮೈಕ್ ಅನುಮತಿ ನೀಡಿ (ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್ಸ್).",
        "service-not-allowed": "ಮೈಕ್ ಅನುಮತಿ ನೀಡಿ (ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್ಸ್).",
        "no-speech": "ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೊಮ್ಮೆ ಪ್ರಯತ್ನಿಸಿ.",
        "network": "ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ.",
      };
      setStatus(m[e.error] || "ಧ್ವನಿ ಗುರುತಿಸಲು ಆಗಲಿಲ್ಲ. ಟೈಪ್ ಮಾಡಬಹುದು.");
    };
    rec.onend = () => {
      listening = false;
      mic.classList.remove("listening");
      mic.setAttribute("aria-pressed", "false");
      if (finalText) ask(finalText);
      else if (statusEl.textContent.startsWith("ಕೇಳುತ್ತಿದ್ದೇನೆ")) setStatus("ಮೈಕ್ ಒತ್ತಿ ಮಾತನಾಡಿ");
    };
    try { rec.start(); } catch (_) {}
  }

  mic.addEventListener("click", () => (listening ? rec.stop() : startListening()));

  // ---------- ask the backend ----------
  async function ask(text) {
    text = text.trim();
    if (!text) return;
    q.value = text;
    $("answer").hidden = false;
    $("heard").textContent = text;
    $("answer-kn").textContent = "…";
    $("answer-en").textContent = "";
    setStatus("ಉತ್ತರ ಹುಡುಕುತ್ತಿದ್ದೇನೆ…");
    try {
      const r = await fetch("/api/advise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, district: $("district").value }),
      });
      if (!r.ok) throw new Error();
      const j = await r.json();
      lastKn = j.kn;
      typeOut($("answer-kn"), j.kn);
      $("answer-en").textContent = j.en;
      $("answer-en").hidden = !$("showEn").checked;
      setStatus("ಉತ್ತರ ಸಿದ್ಧ");
      saveHistory(text);
      loadStats();
      if ($("auto").checked) speak(j.kn);
      $("answer").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    } catch (_) {
      $("answer-kn").textContent = "ಸಂಪರ್ಕ ಸಮಸ್ಯೆ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.";
      setStatus("");
    }
  }

  // reveal letter by letter (grapheme-safe so Kannada conjuncts do not break)
  function typeOut(el, text) {
    const id = ++typing;
    const parts = window.Intl && Intl.Segmenter
      ? Array.from(new Intl.Segmenter("kn", { granularity: "grapheme" }).segment(text), (s) => s.segment)
      : Array.from(text);
    if (reduce) { el.textContent = text; return; }
    el.textContent = "";
    let i = 0;
    (function step() {
      if (id !== typing) return;
      el.textContent += parts.slice(i, i + 2).join("");
      i += 2;
      if (i < parts.length) setTimeout(step, 16);
    })();
  }

  // ---------- voice output ----------
  function stopAudio() {
    if (audio) { audio.pause(); audio = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }

  async function speak(text) {
    stopAudio();
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      audio = new Audio(URL.createObjectURL(blob));
      await audio.play();
    } catch (_) {
      // fall back to the browser's own voice if the server TTS or autoplay failed
      if (!window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "kn-IN";
      speechSynthesis.speak(u);
    }
  }

  $("play").addEventListener("click", () => lastKn && speak(lastKn));
  $("showEn").addEventListener("change", (e) => ($("answer-en").hidden = !e.target.checked));

  // ---------- typing, chips, history ----------
  $("form").addEventListener("submit", (e) => { e.preventDefault(); ask(q.value); });
  $("chips").addEventListener("click", (e) => { if (e.target.tagName === "BUTTON") ask(e.target.textContent); });

  function saveHistory(t) {
    try {
      let h = JSON.parse(localStorage.getItem("kva_history") || "[]").filter((x) => x !== t);
      h.unshift(t);
      localStorage.setItem("kva_history", JSON.stringify(h.slice(0, 6)));
      renderHistory();
    } catch (_) {}
  }
  function renderHistory() {
    let h = [];
    try { h = JSON.parse(localStorage.getItem("kva_history") || "[]"); } catch (_) {}
    $("historyBox").hidden = !h.length;
    const ul = $("history");
    ul.innerHTML = "";
    h.forEach((t) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = t;
      b.onclick = () => ask(t);
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  async function loadStats() {
    try {
      const j = await (await fetch("/api/stats")).json();
      $("stats").textContent = j.total ? `Questions answered: ${j.total}` : "";
    } catch (_) {}
  }

  renderHistory();
  loadStats();
})();
