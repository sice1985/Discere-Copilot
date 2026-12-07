"""Accessible Text-to-Speech Service (Gemini TTS live + es-UY Web Speech fallback)."""

from __future__ import annotations

import base64
import logging
from typing import Dict, Optional

from app.core.config import get_settings
from app.services.ai_pedagogical import GENAI_SDK_AVAILABLE, ai_service, genai_types

logger = logging.getLogger("discere.tts")


class TtsService:
    """Provides accessible Rioplatense Spanish voice feedback for primary students."""

    def __init__(self) -> None:
        self.settings = get_settings()

    async def synthesize(self, text: str) -> Dict[str, Optional[str]]:
        """Synthesize audio with gemini-3.8-flash-lite-tts if live, else return web_speech mode."""
        clean_text = text.strip()
        # In low-cost/free test mode, use zero-cost native browser Web Speech synthesis (es-UY)
        if (self.settings.tts_cost_mode or "").strip().lower() == "free_browser":
            return {
                "mode": "web_speech",
                "mime_type": None,
                "audio_base64": None,
                "lang": "es-UY",
                "text": clean_text,
            }
        client = ai_service._get_client()

        if client is not None and GENAI_SDK_AVAILABLE and genai_types is not None:
            try:  # pragma: no cover - requires live Gemini TTS API
                response = await client.aio.models.generate_content(
                    model=self.settings.gemini_tts_model,
                    contents=(
                        "Lee con voz cálida, pausada y amigable en español rioplatense (Uruguay) "
                        f"para un niño de primaria: {clean_text}"
                    ),
                    config=genai_types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                    ),
                )
                candidates = getattr(response, "candidates", None) or []
                for cand in candidates:
                    content = getattr(cand, "content", None)
                    for part in getattr(content, "parts", None) or []:
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            raw_bytes = inline.data
                            if isinstance(raw_bytes, str):
                                b64_audio = raw_bytes
                            else:
                                b64_audio = base64.b64encode(raw_bytes).decode("ascii")
                            return {
                                "mode": "audio_base64",
                                "mime_type": getattr(inline, "mime_type", None) or "audio/wav",
                                "audio_base64": b64_audio,
                                "lang": "es-UY",
                                "text": clean_text,
                            }
            except Exception as exc:
                logger.info("Gemini TTS unavailable, falling back to browser web_speech: %s", type(exc).__name__)

        return {
            "mode": "web_speech",
            "mime_type": None,
            "audio_base64": None,
            "lang": "es-UY",
            "text": clean_text,
        }


tts_service = TtsService()
