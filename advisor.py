"""Advisory engine: understands a (Kannada or English) text query and builds an answer.

Pipeline:  text -> normalise -> find crop / district / intent -> build answer (kn + en)
"""
import json
import os
import re

BASE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(BASE, "data", "knowledge.json"), encoding="utf-8") as f:
    KB = json.load(f)

DISTRICTS = {d["id"]: d for d in KB["districts"]}
DEFAULT_DISTRICT = "bengaluru"


# ---------- understanding the query ----------
def normalise(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").lower()).strip() + " "


def find_crop(t: str):
    for cid, crop in KB["crops"].items():
        if any(k in t for k in crop["keywords"]):
            return cid
    return None


def find_intent(t: str):
    for intent in KB["intent_order"]:
        if any(k in t for k in KB["intents"][intent]):
            return intent
    return None


def find_district(t: str, fallback: str):
    for did, d in DISTRICTS.items():
        if d["kn"] in t or d["en"].lower() in t:
            return did
    return fallback if fallback in DISTRICTS else DEFAULT_DISTRICT


# ---------- weather (Open-Meteo, free, no API key) ----------
def get_weather(district_id: str):
    import requests

    d = DISTRICTS[district_id]
    r = requests.get(
        "https://api.open-meteo.com/v1/forecast",
        params={
            "latitude": d["lat"],
            "longitude": d["lon"],
            "current": "temperature_2m,relative_humidity_2m",
            "daily": "precipitation_probability_max,temperature_2m_max",
            "timezone": "Asia/Kolkata",
            "forecast_days": 3,
        },
        timeout=8,
    )
    r.raise_for_status()
    j = r.json()
    return {
        "temp": round(j["current"]["temperature_2m"]),
        "humidity": round(j["current"]["relative_humidity_2m"]),
        "rain": [x or 0 for x in j["daily"]["precipitation_probability_max"]],
        "max": [round(x) for x in j["daily"]["temperature_2m_max"]],
    }


def weather_answer(district_id: str):
    d = DISTRICTS[district_id]
    try:
        w = get_weather(district_id)
    except Exception:
        return {
            "kn": "ಈಗ ಹವಾಮಾನ ಮಾಹಿತಿ ಸಿಗುತ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
            "en": "Weather data is not available right now. Please try again in a while.",
        }
    kn = (
        f"{d['kn']} ಹವಾಮಾನ: ಈಗ ತಾಪಮಾನ {w['temp']} ಡಿಗ್ರಿ, ತೇವಾಂಶ ಶೇಕಡಾ {w['humidity']}. "
        f"ಇಂದು ಮಳೆಯ ಸಾಧ್ಯತೆ ಶೇಕಡಾ {w['rain'][0]}, ನಾಳೆ ಶೇಕಡಾ {w['rain'][1]}. "
    )
    en = (
        f"In {d['en']} it is {w['temp']} degrees now with {w['humidity']} percent humidity. "
        f"Chance of rain is {w['rain'][0]} percent today and {w['rain'][1]} percent tomorrow. "
    )
    if max(w["rain"][:2]) >= 60:
        kn += "ಮಳೆ ಬರುವ ಸಾಧ್ಯತೆ ಹೆಚ್ಚಿದೆ. ಗೊಬ್ಬರ ಹಾಕುವುದು ಮತ್ತು ಔಷಧ ಸಿಂಪಡಣೆಯನ್ನು ಮುಂದೂಡಿ."
        en += "Rain is likely. Postpone fertiliser and spraying."
    elif max(w["max"][:2]) >= 35:
        kn += "ಬಿಸಿಲು ಹೆಚ್ಚಿದೆ. ಬೆಳಿಗ್ಗೆ ಅಥವಾ ಸಂಜೆ ನೀರು ಹಾಯಿಸಿ."
        en += "It is hot. Irrigate in the early morning or evening."
    else:
        kn += "ಹವಾಮಾನ ಸಾಮಾನ್ಯವಾಗಿದೆ."
        en += "The weather looks normal."
    return {"kn": kn, "en": en}


# ---------- price (SAMPLE data: replace with Agmarknet/APMC feed) ----------
def price_answer(crop_id):
    sample = KB["market_sample"]
    if crop_id and crop_id in sample:
        c = KB["crops"][crop_id]
        p = sample[crop_id]
        return {
            "kn": f"{c['kn']['name']} ಮಾದರಿ ಬೆಲೆ: ಕ್ವಿಂಟಾಲ್‌ಗೆ ಸುಮಾರು {p} ರೂಪಾಯಿ. ಇದು ಪ್ರದರ್ಶನದ ಮಾದರಿ ಬೆಲೆ ಮಾತ್ರ. ಇಂದಿನ ನಿಜವಾದ ಬೆಲೆಗೆ ನಿಮ್ಮ ಹತ್ತಿರದ ಎಪಿಎಂಸಿ ಮಾರುಕಟ್ಟೆ ಸಂಪರ್ಕಿಸಿ.",
            "en": f"Sample price for {c['en']['name']} is about Rs {p} per quintal. This is demo data only. Check your nearest APMC mandi for today's real price.",
        }
    parts_kn = [f"{KB['crops'][k]['kn']['name']} {v}" for k, v in sample.items()]
    parts_en = [f"{KB['crops'][k]['en']['name']} {v}" for k, v in sample.items()]
    return {
        "kn": "ಮಾದರಿ ಬೆಲೆಗಳು (ಕ್ವಿಂಟಾಲ್‌ಗೆ ರೂಪಾಯಿ): " + ", ".join(parts_kn) + ". ಇವು ಪ್ರದರ್ಶನದ ಬೆಲೆಗಳು ಮಾತ್ರ. ನಿಜವಾದ ಬೆಲೆಗೆ ಎಪಿಎಂಸಿ ಸಂಪರ್ಕಿಸಿ.",
        "en": "Sample prices (Rs per quintal): " + ", ".join(parts_en) + ". Demo data only. Check APMC for real prices.",
    }


# ---------- optional AI fallback ----------
def llm_fallback(text: str):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        return None
    try:
        import requests

        r = requests.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
            json={
                "model": os.environ.get("ANTHROPIC_MODEL", "claude-haiku-5-5"),
                "max_tokens": 350,
                "system": (
                    "You are a farming helper for small farmers in Karnataka, India. "
                    "Answer in very simple Kannada in at most 3 short sentences. "
                    "Give only general, safe advice, never exact pesticide doses, "
                    "and tell the farmer to consult the local agriculture officer for serious problems."
                ),
                "messages": [{"role": "user", "content": text}],
            },
            timeout=20,
        )
        r.raise_for_status()
        kn = r.json()["content"][0]["text"].strip()
        return {"kn": kn, "en": "AI-generated answer (Kannada). Please verify with a local agriculture officer."}
    except Exception:
        return None


# ---------- main entry ----------
def advise(text: str, district: str = DEFAULT_DISTRICT):
    t = normalise(text)
    crop = find_crop(t)
    intent = find_intent(t)
    district = find_district(t, district)

    if intent == "helpline":
        ans = KB["helpline"]
    elif intent == "scheme":
        ans = KB["schemes"]
    elif intent == "weather":
        ans = weather_answer(district)
    elif intent == "price":
        ans = price_answer(crop)
    elif intent == "greeting" and not crop:
        ans = KB["greeting"]
    elif crop:
        c = KB["crops"][crop]
        aspect = intent if intent in ("fertilizer", "sowing", "water", "pest") else None
        if aspect:
            ans = {"kn": f"{c['kn']['name']}: {c['kn'][aspect]}", "en": f"{c['en']['name']}: {c['en'][aspect]}"}
        else:  # crop named but no aspect: give a short overview
            ans = {
                "kn": f"{c['kn']['name']}: {c['kn']['sowing']} {c['kn']['pest']}",
                "en": f"{c['en']['name']}: {c['en']['sowing']} {c['en']['pest']}",
            }
    elif intent in ("fertilizer", "sowing", "water", "pest"):
        ans = KB["need_crop"]
    else:
        ans = llm_fallback(text) or KB["unknown"]
        intent = intent or "unknown"

    return {"intent": intent or "unknown", "crop": crop, "district": district, "kn": ans["kn"], "en": ans["en"]}
