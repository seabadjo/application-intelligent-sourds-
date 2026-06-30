"""
SOURDATE Backend — FastAPI server for deaf/hard-of-hearing accessibility app.

Features:
- JWT email/password auth
- OpenAI Whisper transcription (Voix → Texte)
- OpenAI TTS synthesis (Texte → Voix)
- Environmental sound classification (Whisper + LLM)
- Emergency contacts CRUD + SOS trigger logging
- Subscription state (7-day free trial then Stripe one-time payment for monthly access)
"""
import os
import base64
import json
import tempfile
import logging
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import Optional, List

import jwt
import bcrypt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
import uuid

from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.llm.openai.speech_to_text import OpenAISpeechToText
from emergentintegrations.llm.openai.text_to_speech import OpenAITextToSpeech
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout,
    CheckoutSessionRequest,
)

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# --- Config ---
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ["JWT_ALGORITHM"]
JWT_EXP_DAYS = int(os.environ["JWT_EXP_DAYS"])
TRIAL_DAYS = int(os.environ["TRIAL_DAYS"])
SUBSCRIPTION_PRICE_XOF = int(os.environ["SUBSCRIPTION_PRICE_XOF"])
STRIPE_API_KEY = os.environ["STRIPE_API_KEY"]

# --- MongoDB ---
mongo_client = AsyncIOMotorClient(MONGO_URL)
db = mongo_client[DB_NAME]

# --- App ---
app = FastAPI(title="SOURDATE API")
api = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sourdate")

# --- Sound categories ---
SOUND_CATEGORIES = {
    "dog_bark": {"label_fr": "Chien qui aboie", "emoji": "🐶", "severity": "info"},
    "siren_ambulance": {"label_fr": "Ambulance", "emoji": "🚑", "severity": "danger"},
    "siren_police": {"label_fr": "Sirène de police", "emoji": "🚓", "severity": "danger"},
    "siren_fire": {"label_fr": "Camion de pompiers", "emoji": "🚒", "severity": "danger"},
    "fire_alarm": {"label_fr": "Alarme incendie", "emoji": "🔥", "severity": "critical"},
    "baby_cry": {"label_fr": "Bébé qui pleure", "emoji": "👶", "severity": "warning"},
    "door_knock": {"label_fr": "On frappe à la porte", "emoji": "🚪", "severity": "info"},
    "doorbell": {"label_fr": "Sonnette", "emoji": "🔔", "severity": "info"},
    "car_horn": {"label_fr": "Klaxon", "emoji": "🚲", "severity": "warning"},
    "vehicle_approaching": {"label_fr": "Véhicule en approche", "emoji": "🚗", "severity": "warning"},
    "thunder": {"label_fr": "Tonnerre", "emoji": "🌧️", "severity": "warning"},
    "explosion": {"label_fr": "Explosion", "emoji": "💥", "severity": "critical"},
    "train": {"label_fr": "Train", "emoji": "🚂", "severity": "warning"},
    "speech": {"label_fr": "Parole", "emoji": "💬", "severity": "info"},
    "music": {"label_fr": "Musique", "emoji": "🎵", "severity": "info"},
    "silence": {"label_fr": "Silence", "emoji": "🤫", "severity": "info"},
    "unknown": {"label_fr": "Son non identifié", "emoji": "❓", "severity": "info"},
}


# --- Models ---
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=1)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    created_at: datetime
    trial_ends_at: datetime
    subscription_active_until: Optional[datetime] = None
    preferences: dict = Field(default_factory=dict)


class AuthOut(BaseModel):
    token: str
    user: UserOut


class TranscribeIn(BaseModel):
    audio_base64: str
    mime_type: str = "audio/m4a"
    language: str = "fr"


class TranscribeOut(BaseModel):
    text: str
    transcript_id: str


class TTSIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=4096)
    voice: str = "nova"
    speed: float = 1.0


class TTSOut(BaseModel):
    audio_base64: str
    mime_type: str


class ClassifyIn(BaseModel):
    audio_base64: str
    mime_type: str = "audio/m4a"


class ClassifyOut(BaseModel):
    category: str
    label_fr: str
    emoji: str
    severity: str
    confidence: float
    transcription_hint: Optional[str] = None
    detected_at: datetime


class EmergencyContactIn(BaseModel):
    name: str
    phone: str
    relationship: Optional[str] = None


class EmergencyContact(EmergencyContactIn):
    id: str
    created_at: datetime


class SOSTriggerIn(BaseModel):
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    note: Optional[str] = None


class SOSEvent(BaseModel):
    id: str
    user_id: str
    latitude: Optional[float]
    longitude: Optional[float]
    note: Optional[str]
    triggered_at: datetime
    contacts_notified: List[str]


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    preferences: Optional[dict] = None


class CheckoutCreate(BaseModel):
    months: int = Field(1, ge=1, le=12)


class CheckoutOut(BaseModel):
    url: str
    session_id: str


class SubscriptionStatusOut(BaseModel):
    state: str  # 'trial' | 'active' | 'expired'
    trial_ends_at: datetime
    subscription_active_until: Optional[datetime]
    days_remaining: int
    requires_payment: bool


# --- Auth helpers ---
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


async def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    if not creds:
        raise HTTPException(status_code=401, detail="Token manquant")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token invalide")
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur introuvable")
    return user


def serialize_user(user: dict) -> UserOut:
    return UserOut(
        id=user["id"],
        email=user["email"],
        full_name=user["full_name"],
        created_at=user["created_at"],
        trial_ends_at=user["trial_ends_at"],
        subscription_active_until=user.get("subscription_active_until"),
        preferences=user.get("preferences", {}),
    )


def compute_subscription_state(user: dict) -> SubscriptionStatusOut:
    now = datetime.now(timezone.utc)
    trial_end = user["trial_ends_at"]
    if trial_end.tzinfo is None:
        trial_end = trial_end.replace(tzinfo=timezone.utc)
    sub_until = user.get("subscription_active_until")
    if sub_until and sub_until.tzinfo is None:
        sub_until = sub_until.replace(tzinfo=timezone.utc)

    if sub_until and sub_until > now:
        days = (sub_until - now).days
        return SubscriptionStatusOut(
            state="active",
            trial_ends_at=trial_end,
            subscription_active_until=sub_until,
            days_remaining=max(days, 0),
            requires_payment=False,
        )
    if trial_end > now:
        days = (trial_end - now).days
        return SubscriptionStatusOut(
            state="trial",
            trial_ends_at=trial_end,
            subscription_active_until=sub_until,
            days_remaining=max(days, 0),
            requires_payment=False,
        )
    return SubscriptionStatusOut(
        state="expired",
        trial_ends_at=trial_end,
        subscription_active_until=sub_until,
        days_remaining=0,
        requires_payment=True,
    )


# --- Routes: auth ---
@api.post("/auth/register", response_model=AuthOut)
async def register(payload: RegisterIn):
    existing = await db.users.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
    now = datetime.now(timezone.utc)
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": payload.email.lower(),
        "full_name": payload.full_name,
        "password_hash": hash_password(payload.password),
        "created_at": now,
        "trial_ends_at": now + timedelta(days=TRIAL_DAYS),
        "subscription_active_until": None,
        "preferences": {
            "flash_enabled": True,
            "vibration_enabled": True,
            "high_contrast": False,
        },
    }
    await db.users.insert_one(doc)
    user = {k: v for k, v in doc.items() if k != "password_hash"}
    return AuthOut(token=create_token(user_id), user=serialize_user(user))


@api.post("/auth/login", response_model=AuthOut)
async def login(payload: LoginIn):
    user = await db.users.find_one({"email": payload.email.lower()})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")
    return AuthOut(token=create_token(user["id"]), user=serialize_user(user))


@api.get("/auth/me", response_model=UserOut)
async def me(user: dict = Depends(get_current_user)):
    return serialize_user(user)


@api.patch("/auth/me", response_model=UserOut)
async def update_profile(payload: ProfileUpdate, user: dict = Depends(get_current_user)):
    updates = {}
    if payload.full_name:
        updates["full_name"] = payload.full_name
    if payload.preferences is not None:
        updates["preferences"] = {**user.get("preferences", {}), **payload.preferences}
    if updates:
        await db.users.update_one({"id": user["id"]}, {"$set": updates})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return serialize_user(fresh)


# --- Subscription gate ---
def _ensure_subscription_active(user: dict):
    state = compute_subscription_state(user)
    if state.state == "expired":
        raise HTTPException(
            status_code=402,
            detail="Votre essai gratuit est terminé. Abonnez-vous pour continuer.",
        )


# --- Routes: STT / TTS / Sound detection ---
@api.post("/transcribe", response_model=TranscribeOut)
async def transcribe(payload: TranscribeIn, user: dict = Depends(get_current_user)):
    _ensure_subscription_active(user)
    try:
        audio_bytes = base64.b64decode(payload.audio_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Audio base64 invalide")

    ext_map = {
        "audio/m4a": ".m4a",
        "audio/mp4": ".m4a",
        "audio/x-m4a": ".m4a",
        "audio/mpeg": ".mp3",
        "audio/wav": ".wav",
        "audio/webm": ".webm",
    }
    suffix = ext_map.get(payload.mime_type, ".m4a")

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        result = await stt.transcribe(
            file=tmp_path,
            model="whisper-1",
            response_format="json",
            language=payload.language,
        )
        text = result.text if hasattr(result, "text") else str(result)
    except Exception as e:
        logger.exception("transcribe failed")
        raise HTTPException(status_code=500, detail=f"Erreur de transcription: {e}")
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except OSError:
                pass

    tid = str(uuid.uuid4())
    await db.transcripts.insert_one(
        {
            "id": tid,
            "user_id": user["id"],
            "text": text,
            "created_at": datetime.now(timezone.utc),
        }
    )
    return TranscribeOut(text=text, transcript_id=tid)


@api.post("/tts", response_model=TTSOut)
async def text_to_speech(payload: TTSIn, user: dict = Depends(get_current_user)):
    _ensure_subscription_active(user)
    try:
        tts = OpenAITextToSpeech(api_key=EMERGENT_LLM_KEY)
        audio_b64 = await tts.generate_speech_base64(
            text=payload.text,
            model="tts-1",
            voice=payload.voice if payload.voice in OpenAITextToSpeech.VOICES else "nova",
            speed=max(0.5, min(payload.speed, 2.0)),
            response_format="mp3",
        )
    except Exception as e:
        logger.exception("tts failed")
        raise HTTPException(status_code=500, detail=f"Erreur de synthèse vocale: {e}")

    await db.tts_history.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "text": payload.text,
            "voice": payload.voice,
            "created_at": datetime.now(timezone.utc),
        }
    )
    return TTSOut(audio_base64=audio_b64, mime_type="audio/mpeg")


def _parse_classification_json(raw: str) -> dict:
    """Extract a JSON object from an LLM response (may contain code fences)."""
    raw = raw.strip()
    if "```" in raw:
        # strip code fences
        parts = raw.split("```")
        for part in parts:
            part = part.strip()
            if part.startswith("json"):
                part = part[4:].strip()
            if part.startswith("{"):
                raw = part
                break
    try:
        return json.loads(raw)
    except Exception:
        # fallback: find first {...}
        start = raw.find("{")
        end = raw.rfind("}")
        if start != -1 and end != -1:
            try:
                return json.loads(raw[start : end + 1])
            except Exception:
                pass
    return {}


@api.post("/classify-sound", response_model=ClassifyOut)
async def classify_sound(payload: ClassifyIn, user: dict = Depends(get_current_user)):
    _ensure_subscription_active(user)
    try:
        audio_bytes = base64.b64decode(payload.audio_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Audio base64 invalide")

    ext_map = {
        "audio/m4a": ".m4a",
        "audio/mp4": ".m4a",
        "audio/x-m4a": ".m4a",
        "audio/wav": ".wav",
        "audio/webm": ".webm",
    }
    suffix = ext_map.get(payload.mime_type, ".m4a")

    # Step 1: use Whisper to "transcribe" the ambient audio. Whisper often
    # produces tags like [Music], [Applause], or a short description for
    # non-speech audio, plus full speech if present.
    transcription_hint = ""
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name
        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        prompt = (
            "Decrivez brievement les sons audibles: paroles, bruits, sirenes, "
            "alarmes, animaux, vehicules, etc."
        )
        result = await stt.transcribe(
            file=tmp_path,
            model="whisper-1",
            response_format="json",
            language="fr",
            prompt=prompt,
        )
        transcription_hint = (result.text if hasattr(result, "text") else str(result)) or ""
    except Exception as e:
        logger.warning(f"whisper hint failed: {e}")
    finally:
        if tmp_path:
            try:
                os.remove(tmp_path)
            except OSError:
                pass

    # Step 2: ask an LLM to classify into our category set.
    categories_list = ", ".join(
        f"{k} ({v['label_fr']})" for k, v in SOUND_CATEGORIES.items()
    )
    sys_prompt = (
        "Tu es un classifieur de sons environnementaux pour une application "
        "destinée aux personnes sourdes. Tu reçois une description textuelle "
        "d'un court extrait audio capté par un téléphone. Tu DOIS répondre "
        "uniquement par un objet JSON valide avec les clés: "
        '"category" (clé exacte parmi la liste autorisée), '
        '"confidence" (nombre entre 0 et 1). '
        f"Catégories autorisées : {categories_list}. "
        "Si la description est vide ou ambiguë, retourne "
        '{"category": "unknown", "confidence": 0.2}.'
    )

    user_prompt = (
        f"Description de l'audio capté : « {transcription_hint or '(aucune)'} ». "
        "Classifie ce son."
    )

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"classify-{user['id']}",
            system_message=sys_prompt,
        ).with_model("openai", "gpt-4o-mini")
        response = await chat.send_message(UserMessage(text=user_prompt))
        raw = response if isinstance(response, str) else str(response)
        parsed = _parse_classification_json(raw)
        category = parsed.get("category", "unknown")
        confidence = float(parsed.get("confidence", 0.3))
    except Exception:
        logger.exception("classify llm failed")
        category = "unknown"
        confidence = 0.1

    if category not in SOUND_CATEGORIES:
        category = "unknown"

    meta = SOUND_CATEGORIES[category]
    now = datetime.now(timezone.utc)
    await db.sound_events.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "category": category,
            "confidence": confidence,
            "transcription_hint": transcription_hint,
            "detected_at": now,
        }
    )
    return ClassifyOut(
        category=category,
        label_fr=meta["label_fr"],
        emoji=meta["emoji"],
        severity=meta["severity"],
        confidence=confidence,
        transcription_hint=transcription_hint or None,
        detected_at=now,
    )


# --- Routes: history ---
@api.get("/history/transcripts")
async def list_transcripts(user: dict = Depends(get_current_user)):
    rows = await db.transcripts.find(
        {"user_id": user["id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return rows


@api.get("/history/sound-events")
async def list_sound_events(user: dict = Depends(get_current_user)):
    rows = await db.sound_events.find(
        {"user_id": user["id"]}, {"_id": 0}
    ).sort("detected_at", -1).to_list(50)
    for r in rows:
        meta = SOUND_CATEGORIES.get(r["category"], SOUND_CATEGORIES["unknown"])
        r["label_fr"] = meta["label_fr"]
        r["emoji"] = meta["emoji"]
        r["severity"] = meta["severity"]
    return rows


# --- Routes: emergency contacts & SOS ---
@api.get("/contacts", response_model=List[EmergencyContact])
async def list_contacts(user: dict = Depends(get_current_user)):
    rows = await db.emergency_contacts.find(
        {"user_id": user["id"]}, {"_id": 0, "user_id": 0}
    ).sort("created_at", 1).to_list(50)
    return rows


@api.post("/contacts", response_model=EmergencyContact)
async def add_contact(payload: EmergencyContactIn, user: dict = Depends(get_current_user)):
    cid = str(uuid.uuid4())
    doc = {
        "id": cid,
        "user_id": user["id"],
        "name": payload.name,
        "phone": payload.phone,
        "relationship": payload.relationship,
        "created_at": datetime.now(timezone.utc),
    }
    await db.emergency_contacts.insert_one(doc)
    return EmergencyContact(
        id=cid,
        name=payload.name,
        phone=payload.phone,
        relationship=payload.relationship,
        created_at=doc["created_at"],
    )


@api.delete("/contacts/{contact_id}")
async def delete_contact(contact_id: str, user: dict = Depends(get_current_user)):
    res = await db.emergency_contacts.delete_one(
        {"id": contact_id, "user_id": user["id"]}
    )
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Contact introuvable")
    return {"deleted": True}


@api.post("/sos/trigger", response_model=SOSEvent)
async def trigger_sos(payload: SOSTriggerIn, user: dict = Depends(get_current_user)):
    contacts = await db.emergency_contacts.find(
        {"user_id": user["id"]}, {"_id": 0}
    ).to_list(50)
    eid = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    doc = {
        "id": eid,
        "user_id": user["id"],
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "note": payload.note,
        "triggered_at": now,
        "contacts_notified": [c["phone"] for c in contacts],
    }
    await db.sos_events.insert_one(doc)
    # Real SMS dispatch would go here (Twilio etc.) — out of scope for MVP.
    return SOSEvent(**doc)


@api.get("/sos/history")
async def sos_history(user: dict = Depends(get_current_user)):
    rows = await db.sos_events.find(
        {"user_id": user["id"]}, {"_id": 0, "user_id": 0}
    ).sort("triggered_at", -1).to_list(20)
    return rows


# --- Routes: subscription ---
@api.get("/subscription/status", response_model=SubscriptionStatusOut)
async def subscription_status(user: dict = Depends(get_current_user)):
    return compute_subscription_state(user)


@api.post("/subscription/checkout", response_model=CheckoutOut)
async def create_checkout(
    payload: CheckoutCreate, request: Request, user: dict = Depends(get_current_user)
):
    origin = request.headers.get("origin") or os.environ.get(
        "EXPO_PUBLIC_BACKEND_URL", "https://sourdate.app"
    )
    success_url = (
        f"{origin}/paywall?session_id={{CHECKOUT_SESSION_ID}}&result=success"
    )
    cancel_url = f"{origin}/paywall?result=cancel"
    amount_usd = round(payload.months * (SUBSCRIPTION_PRICE_XOF / 600.0), 2)
    if amount_usd < 0.5:
        amount_usd = 3.99

    checkout = StripeCheckout(api_key=STRIPE_API_KEY)
    req = CheckoutSessionRequest(
        amount=amount_usd,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata={
            "user_id": user["id"],
            "months": str(payload.months),
            "product": "sourdate_premium",
        },
    )
    try:
        session = await checkout.create_checkout_session(req)
    except Exception as e:
        logger.exception("stripe checkout failed")
        raise HTTPException(status_code=500, detail=f"Stripe: {e}")

    await db.checkout_sessions.insert_one(
        {
            "id": session.session_id,
            "user_id": user["id"],
            "months": payload.months,
            "amount_usd": amount_usd,
            "status": "pending",
            "url": session.url,
            "created_at": datetime.now(timezone.utc),
        }
    )
    return CheckoutOut(url=session.url, session_id=session.session_id)


@api.get("/subscription/checkout/{session_id}")
async def check_checkout(session_id: str, user: dict = Depends(get_current_user)):
    sess = await db.checkout_sessions.find_one(
        {"id": session_id, "user_id": user["id"]}, {"_id": 0}
    )
    if not sess:
        raise HTTPException(status_code=404, detail="Session introuvable")
    if sess.get("status") == "paid":
        return {"status": "paid", "subscription": compute_subscription_state(user)}

    checkout = StripeCheckout(api_key=STRIPE_API_KEY)
    try:
        status = await checkout.get_checkout_status(session_id)
    except Exception as e:
        logger.exception("checkout status failed")
        raise HTTPException(status_code=500, detail=f"Stripe: {e}")

    if status.payment_status == "paid" and sess.get("status") != "paid":
        months = sess.get("months", 1)
        now = datetime.now(timezone.utc)
        current_until = user.get("subscription_active_until")
        if current_until and current_until.tzinfo is None:
            current_until = current_until.replace(tzinfo=timezone.utc)
        start_from = current_until if current_until and current_until > now else now
        new_until = start_from + timedelta(days=30 * months)
        await db.users.update_one(
            {"id": user["id"]}, {"$set": {"subscription_active_until": new_until}}
        )
        await db.checkout_sessions.update_one(
            {"id": session_id}, {"$set": {"status": "paid", "paid_at": now}}
        )
        fresh = await db.users.find_one(
            {"id": user["id"]}, {"_id": 0, "password_hash": 0}
        )
        return {"status": "paid", "subscription": compute_subscription_state(fresh)}

    return {
        "status": status.status,
        "payment_status": status.payment_status,
    }


# --- Demo / utility ---
@api.get("/")
async def root():
    return {"name": "SOURDATE API", "version": "1.0.0"}


@api.get("/sound-categories")
async def sound_categories():
    return SOUND_CATEGORIES


app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    mongo_client.close()
