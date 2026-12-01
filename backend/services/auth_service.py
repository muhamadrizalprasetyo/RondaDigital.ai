# ============================================================
# auth_service.py — JWT & Auth Logic
# RondaDigital.ai Backend
# ============================================================
import os
import hmac
import hashlib
import json
import base64
from datetime import datetime, timezone, timedelta
from typing import Optional
from dotenv import load_dotenv

load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_HOURS = 24

# Mock DB Users (In production, stored hashed in MongoDB)
USERS_DB = {
    "operator@rondadigital.ai": {
        "email": "operator@rondadigital.ai",
        "name": "Rizal Perdana",
        "role": "Operator K3",
        "password_hash": hashlib.sha256("password123".encode()).hexdigest(),
    },
    "admin@rondadigital.ai": {
        "email": "admin@rondadigital.ai",
        "name": "Administrator K3",
        "role": "Admin",
        "password_hash": hashlib.sha256("admin123".encode()).hexdigest(),
    },
}

def _urlsafe_b64encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("utf-8")

def _urlsafe_b64decode(data: str) -> bytes:
    padding = "=" * (4 - (len(data) % 4))
    return base64.urlsafe_b64decode(data + padding)

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def validate_jwt_secret() -> None:
    if len(JWT_SECRET) < 32 or JWT_SECRET.lower().startswith(("your_", "replace_")):
        raise RuntimeError(
            "JWT_SECRET must be a private random value with at least 32 characters."
        )

def create_access_token(payload_data: dict, expires_hours: int = TOKEN_EXPIRE_HOURS) -> str:
    validate_jwt_secret()
    header = {"alg": JWT_ALGORITHM, "typ": "JWT"}
    header_json = json.dumps(header, separators=(",", ":")).encode("utf-8")
    encoded_header = _urlsafe_b64encode(header_json)

    payload = payload_data.copy()
    exp = datetime.now(timezone.utc) + timedelta(hours=expires_hours)
    payload["exp"] = int(exp.timestamp())
    payload["iat"] = int(datetime.now(timezone.utc).timestamp())
    
    payload_json = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    encoded_payload = _urlsafe_b64encode(payload_json)

    signing_input = f"{encoded_header}.{encoded_payload}".encode("utf-8")
    signature = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    encoded_signature = _urlsafe_b64encode(signature)

    return f"{encoded_header}.{encoded_payload}.{encoded_signature}"

def verify_access_token(token: str) -> Optional[dict]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        
        encoded_header, encoded_payload, encoded_signature = parts
        header = json.loads(_urlsafe_b64decode(encoded_header).decode("utf-8"))
        if header.get("alg") != JWT_ALGORITHM:
            return None

        signing_input = f"{encoded_header}.{encoded_payload}".encode("utf-8")
        validate_jwt_secret()
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _urlsafe_b64decode(encoded_signature)

        if not hmac.compare_digest(expected_sig, actual_sig):
            return None

        payload_bytes = _urlsafe_b64decode(encoded_payload)
        payload = json.loads(payload_bytes.decode("utf-8"))

        exp = payload.get("exp")
        if type(exp) is not int or datetime.now(timezone.utc).timestamp() >= exp:
            return None  # Token expired

        return payload
    except Exception:
        return None

def authenticate_user(email: str, password_raw: str) -> Optional[dict]:
    user = USERS_DB.get(email.lower().strip())
    if not user:
        return None
    
    input_hash = hash_password(password_raw)
    if not hmac.compare_digest(user["password_hash"], input_hash):
        return None
    
    return {
        "email": user["email"],
        "name": user["name"],
        "role": user["role"],
    }
