import os
import re
import base64
import asyncio
import httpx
from dotenv import load_dotenv
from sarvamai import SarvamAI

load_dotenv()

LANGUAGE_CODES = {
    "English": "en-IN",
    "Telugu": "te-IN",
    "Hindi": "hi-IN",
    "Tamil": "ta-IN",
    "Kannada": "kn-IN",
    "Malayalam": "ml-IN",
    "Bengali": "bn-IN",
    "Marathi": "mr-IN",
}

# Sarvam speaker voices
TTS_SPEAKERS = {
    "English": "shubh",
    "Telugu": "neha",
    "Hindi": "priya",
    "Tamil": "ishita",
    "Kannada": "neha",
    "Malayalam": "pooja",
    "Bengali": "roopa",
    "Marathi": "priya",
}


def get_sarvam_key():
    return os.getenv("SARVAM_API_KEY")


def get_sarvam_client():
    key = get_sarvam_key()

    if not key:
        return None

    return SarvamAI(api_subscription_key=key)


# ---------------------------------------------------------
# SIMPLE CHILD-FRIENDLY TEXT
# ---------------------------------------------------------

def _simple_sentence(text: str) -> str:
    replacements = {
        "vapor": "water in gas form",
        "evaporation": "water changing into gas",
        "photosynthesis": (
            "the process plants use to make food using sunlight"
        ),
        "gravity": (
            "the force that pulls things toward Earth"
        ),
        "condensation": (
            "water vapor changing back into tiny liquid drops"
        ),
        "precipitation": (
            "water falling from clouds as rain, snow or hail"
        ),
    }

    out = text.strip()

    for word, replacement in replacements.items():
        out = re.sub(
            rf"\b{re.escape(word)}\b",
            replacement,
            out,
            flags=re.IGNORECASE,
        )

    return out


# ---------------------------------------------------------
# TRANSLATION
# ---------------------------------------------------------

async def translate(text: str, source: str, target: str, simplify: bool):
    """
    Translate classroom text using Sarvam AI.

    Supports:
    English, Telugu, Hindi, Tamil, Kannada,
    Malayalam, Bengali and Marathi.
    """

    if not text or not text.strip():
        return text, text

    # Sarvam language codes
    language_codes = {
        "English": "en-IN",
        "Telugu": "te-IN",
        "Hindi": "hi-IN",
        "Tamil": "ta-IN",
        "Kannada": "kn-IN",
        "Malayalam": "ml-IN",
        "Bengali": "bn-IN",
        "Marathi": "mr-IN",
    }

    source_code = language_codes.get(source, "en-IN")
    target_code = language_codes.get(target, "te-IN")

    original_text = text.strip()

    # Same-language request
    if source == target:
        translated = original_text
    else:
        try:
            api_key = os.getenv("SARVAM_API_KEY")

            if not api_key:
                raise RuntimeError(
                    "SARVAM_API_KEY is missing from backend .env"
                )

            client = SarvamAI(
                api_subscription_key=api_key
            )

            # Sarvam translation
            response = await asyncio.to_thread(
                lambda: client.text.translate(
                    input=original_text,
                    source_language_code=source_code,
                    target_language_code=target_code
                )
            )

            translated = response.translated_text

            if not translated:
                raise RuntimeError(
                    "Sarvam returned empty translation"
                )

        except Exception as e:
            print(f"❌ Sarvam translation error: {e}")

            # Optional AI fallback
            try:
                fallback = await provider_generate(
                    f"""
Translate the following educational sentence accurately
from {source} to {target}.

Rules:
- Preserve the exact meaning.
- Use natural language.
- Do not explain.
- Return ONLY the translation.

Text:
{original_text}
"""
                )

                translated = fallback.strip() if fallback else original_text

            except Exception as fallback_error:
                print(
                    f"❌ Translation fallback error: "
                    f"{fallback_error}"
                )
                translated = original_text

    # ---------------------------------------------------------
    # Child-friendly simplification
    # ---------------------------------------------------------

    simplified = translated

    if simplify and translated:
        try:
            # For now, keep translation as the simplified text.
            # This guarantees that the translated sentence is
            # always displayed correctly.
            simplified = translated

        except Exception as e:
            print(f"❌ Simplification error: {e}")
            simplified = translated

    return translated, simplified


# ---------------------------------------------------------
# TEXT TO SPEECH
# ---------------------------------------------------------

async def text_to_speech(
    text: str,
    language: str,
    speaker: str | None = None
):
    text = (text or "").strip()

    if not text:
        raise ValueError("Text cannot be empty.")

    client = get_sarvam_client()

    if not client:
        raise RuntimeError(
            "SARVAM_API_KEY is not configured."
        )

    language_code = LANGUAGE_CODES.get(
        language,
        "en-IN"
    )

    selected_speaker = (
        speaker
        or TTS_SPEAKERS.get(language, "shubh")
    )

    try:
        result = await asyncio.to_thread(
            lambda: client.text_to_speech.convert(
                text=text,
                language_code=language_code,
                speaker=selected_speaker,
                model="bulbul:v3",
            )
        )

        # Sarvam SDK returns audios as base64 strings.
        audio_base64 = None

        if hasattr(result, "audios"):
            if result.audios:
                audio_base64 = result.audios[0]

        elif isinstance(result, dict):
            audios = result.get("audios")

            if audios:
                audio_base64 = audios[0]

        if not audio_base64:
            raise RuntimeError(
                "Sarvam TTS returned no audio."
            )

        return {
            "success": True,
            "audio_base64": audio_base64,
            "mime_type": "audio/wav",
            "speaker": selected_speaker,
            "language_code": language_code,
        }

    except Exception as e:
        print("SARVAM TTS ERROR:", repr(e))
        raise


# ---------------------------------------------------------
# SPEECH TO TEXT
# ---------------------------------------------------------

async def speech_to_text(
    audio_bytes: bytes,
    language: str | None = None,
    filename: str = "speech.wav",
):
    client = get_sarvam_client()

    if not client:
        raise RuntimeError(
            "SARVAM_API_KEY is not configured."
        )

    language_code = None

    if language:
        language_code = LANGUAGE_CODES.get(
            language,
            "unknown"
        )

    try:
        # Use Sarvam's STT endpoint through httpx.
        api_key = get_sarvam_key()

        headers = {
            "api-subscription-key": api_key
        }

        files = {
            "file": (
                filename,
                audio_bytes,
                "audio/wav"
            )
        }

        data = {}

        if language_code:
            data["language_code"] = language_code

        data["model"] = os.getenv(
            "SARVAM_STT_MODEL",
            "saaras:v3"
        )

        async with httpx.AsyncClient(
            timeout=60
        ) as http:
            response = await http.post(
                "https://api.sarvam.ai/speech-to-text",
                headers=headers,
                files=files,
                data=data,
            )

        response.raise_for_status()

        result = response.json()

        transcript = (
            result.get("transcript")
            or result.get("text")
            or ""
        )

        return {
            "success": True,
            "text": transcript,
            "language": language,
            "language_code": language_code,
        }

    except Exception as e:
        print("SARVAM STT ERROR:", repr(e))
        raise


# ---------------------------------------------------------
# AI COMPATIBLE PROVIDER
# ---------------------------------------------------------

async def provider_generate(prompt: str) -> str | None:
    provider = os.getenv(
        "AI_PROVIDER",
        "demo"
    )

    api_key = os.getenv("AI_API_KEY")

    base_url = os.getenv(
        "AI_BASE_URL",
        "https://api.openai.com/v1"
    ).rstrip("/")

    model = os.getenv(
        "AI_MODEL",
        "gpt-4o-mini"
    )

    if (
        provider != "openai_compatible"
        or not api_key
    ):
        return None

    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are BhashaLearn AI, "
                    "a safe and encouraging "
                    "primary-school education assistant. "
                    "Use simple age-appropriate language. "
                    "Never request personal information "
                    "from children."
                ),
            },
            {
                "role": "user",
                "content": prompt,
            },
        ],
        "temperature": 0.2,
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(
        timeout=30
    ) as client:
        response = await client.post(
            f"{base_url}/chat/completions",
            json=payload,
            headers=headers,
        )

        response.raise_for_status()

        return response.json()["choices"][0]["message"]["content"]


# ---------------------------------------------------------
# AI TUTOR
# ---------------------------------------------------------

async def tutor(
    message: str,
    language: str,
    grade: str
):
    ai = await provider_generate(
        f"""
Answer this question for a {grade} student
in {language}.

Use:
1. A simple explanation
2. One example
3. One curiosity question

Question:
{message}
"""
    )

    if ai:
        answer = ai

    else:
        low = message.lower()

        if "evapor" in low:
            answer = (
                "Evaporation happens when heat gives "
                "water particles enough energy to escape "
                "into the air. Wet clothes drying in "
                "sunlight are a simple example."
            )

        elif "photosynthesis" in low:
            answer = (
                "Photosynthesis is how green plants "
                "make food using sunlight, water and "
                "carbon dioxide. Leaves act like tiny "
                "food factories."
            )

        elif "gravity" in low:
            answer = (
                "Gravity is the force that pulls objects "
                "toward Earth. That is why a ball falls "
                "when you drop it."
            )

        elif "fraction" in low:
            answer = (
                "A fraction shows part of a whole. "
                "If a pizza is cut into 4 equal pieces "
                "and you eat 1, you ate 1/4."
            )

        else:
            answer = (
                "Great question! Start with the main idea, "
                "connect it to something you see every day, "
                "and then test yourself with a small example."
            )

    return (
        answer,
        "Would you like a simple example, "
        "a picture idea, or a quick quiz?"
    )


# ---------------------------------------------------------
# LESSON GENERATOR
# ---------------------------------------------------------

async def create_lesson(
    title: str,
    content: str,
    language: str
):
    ai = await provider_generate(
        f"""
Create a primary-school learning pack
in {language}.

Include:
- Short summary
- Four key points
- Four vocabulary terms
- One learning objective

Title:
{title}

Content:
{content}
"""
    )

    if ai:
        summary = ai

        key_points = [
            "Understand the main idea",
            "Connect it to daily life",
            "Remember the key vocabulary",
            "Check understanding with a quiz",
        ]

        vocabulary = [
            "concept",
            "example",
            "observation",
            "learning",
        ]

        objective = (
            "Students can explain the central "
            "idea in their own words."
        )

    else:
        sentences = [
            s.strip()
            for s in re.split(
                r"(?<=[.!?])\s+",
                content.strip()
            )
            if s.strip()
        ]

        summary = (
            " ".join(sentences[:2])
            if sentences
            else content
        )

        key_points = (
            sentences[:4]
            or [content]
        )[:4]

        while len(key_points) < 4:
            key_points.append(
                "Review the idea with a real-life example."
            )

        vocabulary = list(
            dict.fromkeys(
                re.findall(
                    r"\b[A-Za-z]{5,}\b",
                    content
                )
            )
        )[:4]

        while len(vocabulary) < 4:
            vocabulary.append(
                [
                    "learn",
                    "observe",
                    "practice",
                    "explain",
                ][len(vocabulary)]
            )

        objective = (
            f"Students can explain "
            f"{title.lower()} using a simple example."
        )

    return (
        summary,
        key_points,
        vocabulary,
        objective,
    )


# ---------------------------------------------------------
# RECOMMENDATIONS
# ---------------------------------------------------------

def get_recommendations(
    subject: str = "Science"
):
    data = {
        "Science": [
            {
                "title": "The Water Cycle",
                "type": "Lesson",
                "level": "Grade 5",
                "progress": 68,
                "reason": (
                    "Builds on your current science streak."
                ),
            },
            {
                "title": "States of Matter",
                "type": "Micro-lesson",
                "level": "Grade 5",
                "progress": 0,
                "reason": (
                    "Strengthens the next concept."
                ),
            },
            {
                "title": "Evaporation Lab",
                "type": "Activity",
                "level": "Grade 5",
                "progress": 0,
                "reason": (
                    "Learn by doing at home or in class."
                ),
            },
        ],

        "Mathematics": [
            {
                "title": "Fractions Around Us",
                "type": "Lesson",
                "level": "Grade 5",
                "progress": 42,
                "reason": (
                    "Practice parts of a whole."
                ),
            },
            {
                "title": "Fraction Flashcards",
                "type": "Practice",
                "level": "Grade 5",
                "progress": 0,
                "reason": (
                    "Fast confidence-building practice."
                ),
            },
        ],

        "English": [
            {
                "title": "Vocabulary Builder",
                "type": "Practice",
                "level": "Grade 5",
                "progress": 52,
                "reason": (
                    "Improve everyday academic words."
                ),
            },
            {
                "title": "Story Comprehension",
                "type": "Lesson",
                "level": "Grade 5",
                "progress": 0,
                "reason": (
                    "Practice reading for meaning."
                ),
            },
        ],
    }

    return data.get(
        subject,
        data["Science"]
    )