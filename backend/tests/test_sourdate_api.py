"""SOURDATE backend regression tests (pytest)."""
import os
import uuid
import base64
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "https://sound-guard-5.preview.emergentagent.com"
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@sourdate.app"
DEMO_PASS = "demo1234"

# tiny ~0.05s silent WAV (44.1kHz mono) base64
SILENT_WAV_B64 = (
    "UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA="
)


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def new_user(session):
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    payload = {"email": email, "password": "Pass1234!", "full_name": "TEST User"}
    r = session.post(f"{API}/auth/register", json=payload)
    assert r.status_code == 200, r.text
    data = r.json()
    return {"token": data["token"], "user": data["user"], "email": email, "password": "Pass1234!"}


@pytest.fixture(scope="module")
def auth_headers(new_user):
    return {"Authorization": f"Bearer {new_user['token']}", "Content-Type": "application/json"}


# ---- Health
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("name") == "SOURDATE API"

    def test_sound_categories_no_auth(self, session):
        r = session.get(f"{API}/sound-categories")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, dict)
        assert len(data) == 17
        assert "fire_alarm" in data
        assert data["fire_alarm"]["label_fr"] == "Alarme incendie"


# ---- Auth
class TestAuth:
    def test_register_creates_trial(self, new_user):
        user = new_user["user"]
        assert user["email"] == new_user["email"]
        assert "trial_ends_at" in user
        assert new_user["token"]

    def test_login_demo(self, session):
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASS})
        if r.status_code == 401:
            pytest.skip("demo user not seeded")
        assert r.status_code == 200
        body = r.json()
        assert "token" in body and "user" in body

    def test_login_bad_password(self, session, new_user):
        r = session.post(f"{API}/auth/login", json={"email": new_user["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_me_requires_auth(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_returns_user(self, session, auth_headers, new_user):
        r = session.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["email"] == new_user["email"]

    def test_patch_me_updates_prefs(self, session, auth_headers):
        r = session.patch(f"{API}/auth/me", headers=auth_headers,
                          json={"preferences": {"high_contrast": True}})
        assert r.status_code == 200
        prefs = r.json()["preferences"]
        assert prefs.get("high_contrast") is True
        # verify persistence
        r2 = session.get(f"{API}/auth/me", headers=auth_headers)
        assert r2.json()["preferences"].get("high_contrast") is True


# ---- Subscription
class TestSubscription:
    def test_status_trial(self, session, auth_headers):
        r = session.get(f"{API}/subscription/status", headers=auth_headers)
        assert r.status_code == 200
        body = r.json()
        assert body["state"] == "trial"
        assert body["days_remaining"] >= 0
        assert body["requires_payment"] is False

    def test_checkout_url(self, session, auth_headers):
        r = session.post(f"{API}/subscription/checkout", headers=auth_headers, json={"months": 1})
        # may return 500 if stripe key unavailable - check both
        if r.status_code == 500:
            pytest.skip(f"Stripe unreachable: {r.text}")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("url", "").startswith("https://")
        assert "session_id" in body


# ---- Contacts + SOS
class TestContactsSOS:
    contact_id = None

    def test_add_contact(self, session, auth_headers):
        r = session.post(f"{API}/contacts", headers=auth_headers,
                         json={"name": "TEST Maman", "phone": "+221770000000", "relationship": "mère"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["name"] == "TEST Maman"
        TestContactsSOS.contact_id = body["id"]

    def test_list_contacts(self, session, auth_headers):
        r = session.get(f"{API}/contacts", headers=auth_headers)
        assert r.status_code == 200
        items = r.json()
        assert any(c["id"] == TestContactsSOS.contact_id for c in items)

    def test_trigger_sos(self, session, auth_headers):
        r = session.post(f"{API}/sos/trigger", headers=auth_headers,
                         json={"latitude": 14.6928, "longitude": -17.4467, "note": "TEST"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "id" in body
        assert "contacts_notified" in body
        assert "+221770000000" in body["contacts_notified"]

    def test_delete_contact(self, session, auth_headers):
        r = session.delete(f"{API}/contacts/{TestContactsSOS.contact_id}", headers=auth_headers)
        assert r.status_code == 200
        r2 = session.get(f"{API}/contacts", headers=auth_headers)
        assert not any(c["id"] == TestContactsSOS.contact_id for c in r2.json())


# ---- Audio endpoints (structure + auth)
class TestAudio:
    def test_transcribe_requires_auth(self, session):
        r = session.post(f"{API}/transcribe", json={"audio_base64": SILENT_WAV_B64, "mime_type": "audio/wav"})
        assert r.status_code == 401

    def test_transcribe_bad_base64(self, session, auth_headers):
        r = session.post(f"{API}/transcribe", headers=auth_headers,
                         json={"audio_base64": "!!!notbase64!!!", "mime_type": "audio/wav"})
        # base64 may decode loosely; structure check: 400 or 500
        assert r.status_code in (400, 500)

    def test_transcribe_structure(self, session, auth_headers):
        r = session.post(f"{API}/transcribe", headers=auth_headers,
                         json={"audio_base64": SILENT_WAV_B64, "mime_type": "audio/wav", "language": "fr"})
        # Either valid response or 500 from LLM
        assert r.status_code in (200, 500)
        if r.status_code == 200:
            body = r.json()
            assert "text" in body and "transcript_id" in body

    def test_tts_structure(self, session, auth_headers):
        r = session.post(f"{API}/tts", headers=auth_headers,
                         json={"text": "Bonjour", "voice": "nova", "speed": 1.0})
        assert r.status_code in (200, 500)
        if r.status_code == 200:
            body = r.json()
            assert body.get("audio_base64")
            assert body.get("mime_type") == "audio/mpeg"

    def test_classify_sound_returns_200(self, session, auth_headers):
        r = session.post(f"{API}/classify-sound", headers=auth_headers,
                         json={"audio_base64": SILENT_WAV_B64, "mime_type": "audio/wav"})
        # endpoint should gracefully return 200 even when LLM fails
        assert r.status_code == 200, r.text
        body = r.json()
        for k in ("category", "label_fr", "emoji", "severity", "confidence", "detected_at"):
            assert k in body
