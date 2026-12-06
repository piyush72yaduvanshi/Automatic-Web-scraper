"""Multimodal AI Media Generation Service (Gemini 2.5 Image, TTS Audio, Veo Video & OpenRouter)."""

import base64
import io
import logging
import wave
from typing import Dict, Any, Optional
import httpx

from app.core.config import settings
from app.services.storage_service import MinIOStorageService

logger = logging.getLogger(__name__)


def _pcm_to_wav_bytes(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, sample_width: int = 2) -> bytes:
    """Wrap raw L16 PCM bytes from Gemini TTS into a standard browser-playable WAV container."""
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(sample_width)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)
    return buf.getvalue()


class MediaGenerationService:
    """Generates AI Images, Audio/Voiceovers, and Videos via Gemini 2.5 & OpenRouter."""

    @classmethod
    async def generate_image(
        cls,
        prompt: str,
        aspect_ratio: str = "16:9",
    ) -> Dict[str, Any]:
        """Generate an image via Gemini 2.5 Flash Image, OpenRouter Image, or branded Pillow fallback."""
        gemini_key = settings.GEMINI_API_KEY
        openrouter_key = settings.OPENROUTER_API_KEY

        # 1. Try Gemini 2.5 Flash Image
        if gemini_key:
            model = getattr(settings, "GEMINI_IMAGE_MODEL", "gemini-2.5-flash-image")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseModalities": ["IMAGE"],
                    "imageConfig": {"aspectRatio": aspect_ratio},
                    "candidateCount": 1,
                },
            }
            try:
                async with httpx.AsyncClient(timeout=45.0, trust_env=False) as client:
                    resp = await client.post(url, json=payload)
                    if resp.status_code == 200:
                        data = resp.json()
                        parts = (
                            data.get("candidates", [{}])[0]
                            .get("content", {})
                            .get("parts", [])
                        )
                        for part in parts:
                            inline = part.get("inlineData") or part.get("inline_data")
                            if inline and inline.get("data"):
                                mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
                                ext = "jpg" if "jpeg" in mime else "png"
                                img_bytes = base64.b64decode(inline["data"])
                                stored = MinIOStorageService.upload_bytes(
                                    data=img_bytes,
                                    filename=f"gemini_image.{ext}",
                                    content_type=mime,
                                    folder="ai-images",
                                )
                                return {
                                    "success": True,
                                    "provider": "gemini",
                                    "model": model,
                                    "url": f"/api/v1/storage/files/{stored['object_name']}",
                                    "storage_url": stored.get("url"),
                                    "object_name": stored.get("object_name"),
                                }
                    else:
                        logger.warning(f"Gemini Image API status {resp.status_code}: {resp.text[:300]}")
            except Exception as e:
                logger.warning(f"Gemini Image error: {e}")

        # 2. Try OpenRouter Image Model
        if openrouter_key:
            or_url = "https://openrouter.ai/api/v1/chat/completions"
            or_headers = {
                "Authorization": f"Bearer {openrouter_key}",
                "HTTP-Referer": settings.FRONTEND_URL,
                "X-Title": settings.APP_NAME,
            }
            or_payload = {
                "model": "google/gemini-2.5-flash-image",
                "messages": [{"role": "user", "content": prompt}],
                "modalities": ["image", "text"],
            }
            try:
                async with httpx.AsyncClient(timeout=45.0, trust_env=False) as client:
                    resp = await client.post(or_url, headers=or_headers, json=or_payload)
                    if resp.status_code == 200:
                        data = resp.json()
                        msg = data.get("choices", [{}])[0].get("message", {})
                        images = msg.get("images", [])
                        if images:
                            img_url_data = images[0].get("image_url", {}).get("url", "")
                            if img_url_data.startswith("data:image") and "," in img_url_data:
                                b64_part = img_url_data.split(",", 1)[1]
                                img_bytes = base64.b64decode(b64_part)
                                stored = MinIOStorageService.upload_bytes(
                                    data=img_bytes,
                                    filename="openrouter_image.png",
                                    content_type="image/png",
                                    folder="ai-images",
                                )
                                return {
                                    "success": True,
                                    "provider": "openrouter",
                                    "model": "google/gemini-2.5-flash-image",
                                    "url": f"/api/v1/storage/files/{stored['object_name']}",
                                    "storage_url": stored.get("url"),
                                    "object_name": stored.get("object_name"),
                                }
                    else:
                        logger.warning(f"OpenRouter Image status {resp.status_code}: {resp.text[:300]}")
            except Exception as e:
                logger.warning(f"OpenRouter Image error: {e}")

        # 3. Branded Pillow fallback (works even with zero API keys)
        stored = MinIOStorageService.generate_and_store_creative_image(
            title=prompt[:60],
            text_overlay="AI Studio Visual (Configure Gemini/OpenRouter key in Settings for photorealistic AI)",
            platform="LINKEDIN",
        )
        return {
            "success": True,
            "provider": "local_fallback",
            "model": "pillow_creative",
            "url": f"/api/v1/storage/files/{stored['object_name']}",
            "storage_url": stored.get("url"),
            "object_name": stored.get("object_name"),
            "note": "Add GEMINI_API_KEY or OPENROUTER_API_KEY in Settings -> API Keys for photorealistic AI images.",
        }

    @classmethod
    async def generate_audio(
        cls,
        text: str,
        voice_name: str = "Kore",
    ) -> Dict[str, Any]:
        """Generate natural speech audio (WAV) using Gemini 2.5 Flash Preview TTS."""
        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            return {
                "success": False,
                "error": "GEMINI_API_KEY is not configured. Please add it in Settings -> API Keys.",
            }

        model = getattr(settings, "GEMINI_TTS_MODEL", "gemini-3-1-flash-tts")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        payload = {
            "contents": [{"parts": [{"text": text}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {
                        "prebuiltVoiceConfig": {"voiceName": voice_name}
                    }
                },
            },
        }

        async with httpx.AsyncClient(timeout=45.0, trust_env=False) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                return {
                    "success": False,
                    "error": f"Gemini TTS error ({resp.status_code}): {resp.text[:300]}",
                }

            data = resp.json()
            parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
            for part in parts:
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    mime = (inline.get("mimeType") or inline.get("mime_type") or "").lower()
                    raw_bytes = base64.b64decode(inline["data"])
                    if "wav" in mime or raw_bytes[:4] == b"RIFF":
                        wav_bytes = raw_bytes
                    else:
                        wav_bytes = _pcm_to_wav_bytes(raw_bytes, sample_rate=24000)

                    stored = MinIOStorageService.upload_bytes(
                        data=wav_bytes,
                        filename=f"gemini_tts_{voice_name.lower()}.wav",
                        content_type="audio/wav",
                        folder="ai-audio",
                    )
                    return {
                        "success": True,
                        "provider": "gemini",
                        "model": model,
                        "voice": voice_name,
                        "url": f"/api/v1/storage/files/{stored['object_name']}",
                        "storage_url": stored.get("url"),
                        "object_name": stored.get("object_name"),
                    }

        return {"success": False, "error": "Gemini TTS returned no audio data."}

    @classmethod
    async def start_video_generation(
        cls,
        prompt: str,
        aspect_ratio: str = "16:9",
        duration_seconds: int = 8,
    ) -> Dict[str, Any]:
        """Start asynchronous Gemini Veo video generation (:predictLongRunning)."""
        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            return {
                "success": False,
                "error": "GEMINI_API_KEY is not configured. Please add it in Settings -> API Keys.",
            }

        model = getattr(settings, "GEMINI_VIDEO_MODEL", "veo-2.0-generate-001")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:predictLongRunning"
        headers = {
            "x-goog-api-key": gemini_key,
            "Content-Type": "application/json",
        }
        payload = {
            "instances": [{"prompt": prompt}],
            "parameters": {
                "sampleCount": 1,
                "aspectRatio": aspect_ratio,
                "durationSeconds": duration_seconds,
            },
        }

        async with httpx.AsyncClient(timeout=30.0, trust_env=False) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code != 200:
                return {
                    "success": False,
                    "error": f"Gemini Video API error ({resp.status_code}): {resp.text[:300]}",
                }
            data = resp.json()
            return {
                "success": True,
                "provider": "gemini",
                "model": model,
                "operation_name": data.get("name"),
                "done": bool(data.get("done", False)),
            }

    @classmethod
    async def poll_video_operation(cls, operation_name: str) -> Dict[str, Any]:
        """Poll a Gemini Veo long-running operation and store the .mp4 when complete."""
        gemini_key = settings.GEMINI_API_KEY
        if not gemini_key:
            return {"done": True, "success": False, "error": "GEMINI_API_KEY not configured."}

        clean_op = operation_name.lstrip("/")
        url = f"https://generativelanguage.googleapis.com/v1beta/{clean_op}"
        headers = {"x-goog-api-key": gemini_key}

        async with httpx.AsyncClient(timeout=60.0, trust_env=False) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code != 200:
                return {"done": True, "success": False, "error": f"Poll error ({resp.status_code}): {resp.text[:250]}"}
            data = resp.json()
            if not data.get("done"):
                return {"done": False, "status": "RUNNING", "operation_name": operation_name}

            if data.get("error"):
                return {"done": True, "success": False, "error": str(data["error"])}

            # Extract video URI from response
            gen_resp = data.get("response", {}).get("generateVideoResponse", {})
            samples = gen_resp.get("generatedSamples") or data.get("response", {}).get("generatedVideos") or []
            video_uri = None
            if samples:
                video_uri = (samples[0].get("video") or {}).get("uri")

            if not video_uri:
                return {"done": True, "success": False, "error": "Video completed but no download URI was returned."}

            dl_resp = await client.get(video_uri, headers=headers, follow_redirects=True)
            if dl_resp.status_code != 200:
                return {"done": True, "success": False, "error": f"Failed to download generated video ({dl_resp.status_code})"}

            stored = MinIOStorageService.upload_bytes(
                data=dl_resp.content,
                filename="gemini_veo_video.mp4",
                content_type="video/mp4",
                folder="ai-video",
            )
            return {
                "done": True,
                "success": True,
                "url": f"/api/v1/storage/files/{stored['object_name']}",
                "storage_url": stored.get("url"),
                "object_name": stored.get("object_name"),
            }
