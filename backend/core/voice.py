"""
Voice layer — audio recording, transcription (STT), and text-to-speech (TTS).

Both transcribe_audio and text_to_speech are stubs that can be swapped
for real implementations (Whisper, Google STT, ElevenLabs, edge-tts, etc.).
"""

from __future__ import annotations

import logging
import os
import requests
import time
import base64
from pathlib import Path

from core.config_loader import cfg

logger = logging.getLogger(__name__)

AUDIO_DIR = Path(cfg.storage.versioned_audio_dir)

language_map = {
    "English": "en",
    "Assaemese": "as",
    "Bengali": "bn",
    "Gujarati": "gu",
    "Hindi": "hi",
    "Kannada": "kn",
    "Malayalam": "ml",
    "Marathi": "mr",
    "Nepali": "ne",
    "Oriya": "or",
    "Punjabi": "pa",
    "Sanskrit": "sa",
    "Telugu": "te",
    "Tamil": "ta",
    "Urdu": "ur",
}

class DhruvaClient:
    def __init__(
            self,
            api_key: str,
            domain: str="https://api.dhruva.ekstep.ai"
    ) -> None:
        if not api_key:
            logger.warning("DHRUVA_API_KEY is not set — voice transcription will fail")
        self.http_headers: dict = {
            "authorization": api_key or "",
        }
        self.inference_url: str = f"{domain.rstrip('/')}/services/inference"
        logger.debug(f"DhruvaClient initialized with inference_url={self.inference_url}")

    def run_asr(self, service_id: str, src_lang_code: str, audio_path: str) -> str:
        request_url = f"{self.inference_url}/asr?serviceId={service_id}"
        logger.debug(f"ASR request: url={request_url} lang={src_lang_code} audio_path={audio_path}")

        # Read audio from file and encode it as string so that it can transmitted in a JSON payload
        with open(audio_path, "rb") as f:
            audio_bytes = f.read()
        audio_content: str = base64.b64encode(audio_bytes).decode("utf-8")
        logger.debug(f"Audio file size: {len(audio_bytes)} bytes")

        inference_cfg: dict = {
            "language": {
                "sourceLanguage": src_lang_code
            },
        }

        inference_inputs: list = [
            {
                "audioContent": audio_content
            }
        ]

        try:
            response: requests.Response = requests.post(
                request_url,
                headers=self.http_headers,
                json={
                    "config": inference_cfg,
                    "audio": inference_inputs,
                },
                timeout=30,
            )
        except requests.exceptions.Timeout:
            logger.error("Dhruva ASR request timed out after 30s")
            raise
        except requests.exceptions.ConnectionError as e:
            logger.error(f"Dhruva ASR connection error: {e}")
            raise

        logger.debug(f"ASR response status: {response.status_code}")
        if response.status_code != 200:
            logger.error(
                f"Dhruva ASR failed | status={response.status_code} "
                f"| url={request_url} | lang={src_lang_code} "
                f"| service_id={service_id} | response_body={response.text[:500]}"
            )
            return "####ERROR IN VOICE MODE. PLEASE TYPE YOUR MESSAGE.####"

        resp_json = response.json()
        logger.debug(f"ASR response JSON keys: {list(resp_json.keys())}")
        transcript = resp_json["output"][0]["source"]
        logger.info(f"ASR transcript (lang={src_lang_code}): {transcript[:100]!r}")
        return transcript

def transcribe_audio(audio_path: str, language: str = "English") -> str:
    """
    Takes a local audio file path (WAV/MP3/OGG) and the language and returns the transcript using
    Dhruva ASR API.
    Returns transcript string.
    """
    logger.info(f"Transcribe_audio called with language={language}, audio_path={audio_path}")
    api_key = os.getenv("DHRUVA_API_KEY") or ""
    client = DhruvaClient(api_key=api_key)
    if language == "English":
        service_id = "ai4bharat/whisper--gpu-t4"
    else:
        service_id = "ai4bharat/conformer-multilingual-all--gpu-t4"
    try:
        transcript = client.run_asr(
            service_id=service_id,
            src_lang_code=language_map.get(language, "en"),
            audio_path=audio_path
            )
    except Exception as e:
        logger.error(f"Error occurred while transcribing audio: {e}")
        return "####ERROR IN VOICE MODE. PLEASE TYPE YOUR MESSAGE.####"
    return transcript


# ── TTS Stub ──────────────────────────────────────────────────────────

def text_to_speech(text: str) -> bytes | None:
    """
    Returns audio bytes (MP3) or None.

    TODO: Replace stub with actual TTS, e.g.:
        - Google TTS
        - ElevenLabs
        - edge-tts (free, offline)
    """
    logger.info("[STUB] text_to_speech called")
    return None


# ── File Helpers ──────────────────────────────────────────────────────

def save_audio_file(
    audio_bytes: bytes,
    user_id: str,
    session_id: str,
    role: str = "user",
    extension: str = "wav",
) -> str:
    """
    Save raw audio bytes to disk and return the file path.
    Path format: <audio_dir>/<user_id>/<session_id>/<timestamp>_<role>.<ext>
    """
    directory = AUDIO_DIR / user_id / session_id
    directory.mkdir(parents=True, exist_ok=True)

    filename = f"{int(time.time())}_{role}.{extension}"
    filepath = directory / filename
    filepath.write_bytes(audio_bytes)
    return str(filepath)
