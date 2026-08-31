import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Languages,
  Mic,
  MicOff,
  Send,
  Volume2,
  Keyboard,
  MessageCircle,
  X,
  Wifi,
  WifiOff,
  Loader2,
  UserRound
} from "lucide-react";

/* =========================================================
   API
========================================================= */

const API =
  import.meta.env.VITE_API_URL ||
  "http://127.0.0.1:8000/api";

/* =========================================================
   LANGUAGES
========================================================= */

const LANGUAGES = [
  "English",
  "Telugu",
  "Hindi",
  "Tamil",
  "Kannada",
  "Malayalam",
  "Bengali",
  "Marathi",
  "Ho",
  "Mundari",
  "Santali"
];

/* =========================================================
   BROWSER SPEECH CODES
========================================================= */

const SPEECH_CODES = {
  English: "en-IN",
  Telugu: "te-IN",
  Hindi: "hi-IN",
  Tamil: "ta-IN",
  Kannada: "kn-IN",
  Malayalam: "ml-IN",
  Bengali: "bn-IN",
  Marathi: "mr-IN",

  /*
    Browser support for these languages varies.
    These are fallback recognition codes.
  */
  Ho: "hi-IN",
  Mundari: "hi-IN",
  Santali: "sat-IN"
};

/* =========================================================
   DEFAULT SPEAKERS
========================================================= */

const DEFAULT_SPEAKERS = {
  English: "shubh",
  Telugu: "neha",
  Hindi: "priya",
  Tamil: "ishita",
  Kannada: "neha",
  Malayalam: "pooja",
  Bengali: "roopa",
  Marathi: "priya",
  Ho: "shubh",
  Mundari: "shubh",
  Santali: "shubh"
};

/* =========================================================
   SARVAM TTS LANGUAGES
========================================================= */

const SARVAM_TTS_LANGUAGES = new Set([
  "English",
  "Telugu",
  "Hindi",
  "Tamil",
  "Kannada",
  "Malayalam",
  "Bengali",
  "Marathi"
]);

/* =========================================================
   HELPERS
========================================================= */

function cleanText(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim();
}

/* =========================================================
   API HELPER
========================================================= */

async function api(path, body = null, method = "POST") {
  const url = `${API}${path}`;

  console.log("BhashaLearn API:", method, url, body);

  let response;

  try {
    response = await fetch(url, {
      method,

      headers: {
        Accept: "application/json",

        ...(body
          ? {
              "Content-Type": "application/json"
            }
          : {})
      },

      body: body
        ? JSON.stringify(body)
        : undefined
    });
  } catch (error) {
    console.error("API connection error:", error);

    throw new Error(
      "Cannot connect to BhashaLearn backend. Make sure FastAPI is running on port 8000."
    );
  }

  const raw = await response.text();

  let data = {};

  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error(
      `Backend returned invalid JSON: ${raw.slice(0, 300)}`
    );
  }

  if (!response.ok) {
    throw new Error(
      data?.detail ||
        data?.message ||
        `API request failed with status ${response.status}`
    );
  }

  return data;
}

/* =========================================================
   SENTENCE DETECTION
========================================================= */

function splitCompletedSentences(text) {
  const value = cleanText(text);

  if (!value) {
    return {
      sentences: [],
      remainder: ""
    };
  }

  const sentences = [];

  let start = 0;

  /*
    Supports:
    English .
    Telugu .
    Hindi ।
    Bengali ।
    Tamil ।
    Kannada ।
    Malayalam ।
    etc.
  */

  const punctuation = ".!?।！？";

  for (let i = 0; i < value.length; i += 1) {
    const char = value[i];

    const next = value[i + 1] || "";

    /*
      Avoid splitting numbers such as 3.14
    */

    const decimal =
      /[0-9]/.test(char) &&
      /[0-9]/.test(next);

    if (
      punctuation.includes(char) &&
      !decimal
    ) {
      const sentence = cleanText(
        value.slice(start, i + 1)
      );

      if (sentence.length >= 2) {
        sentences.push(sentence);
      }

      start = i + 1;
    }
  }

  return {
    sentences,

    remainder: cleanText(
      value.slice(start)
    )
  };
}

/* =========================================================
   AUDIO DECODER
========================================================= */

function decodeAudio(base64) {
  const binary = atob(base64);

  const bytes = new Uint8Array(
    binary.length
  );

  for (
    let i = 0;
    i < binary.length;
    i += 1
  ) {
    bytes[i] =
      binary.charCodeAt(i);
  }

  return bytes.buffer;
}

/* =========================================================
   PLAY BACKEND AUDIO
========================================================= */

async function playAudio(
  data,
  volume = 1
) {
  if (!data?.audio_base64) {
    throw new Error(
      "No audio was returned by the TTS service."
    );
  }

  const AudioContext =
    window.AudioContext ||
    window.webkitAudioContext;

  if (!AudioContext) {
    throw new Error(
      "Your browser does not support audio playback."
    );
  }

  const ctx = new AudioContext();

  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const audioBuffer =
      await ctx.decodeAudioData(
        decodeAudio(data.audio_base64)
      );

    const source =
      ctx.createBufferSource();

    const gain =
      ctx.createGain();

    const compressor =
      ctx.createDynamicsCompressor();

    /*
      Practical volume boost.
    */

    const safeVolume =
      Math.min(
        1.5,
        Math.max(
          0.1,
          Number(volume) || 1
        )
      );

    gain.gain.value =
      safeVolume;

    /*
      Keep speech clear.
    */

    compressor.threshold.value =
      -10;

    compressor.knee.value =
      15;

    compressor.ratio.value =
      4;

    compressor.attack.value =
      0.003;

    compressor.release.value =
      0.2;

    source.buffer =
      audioBuffer;

    source.connect(gain);

    gain.connect(
      compressor
    );

    compressor.connect(
      ctx.destination
    );

    await new Promise(
      (resolve, reject) => {
        source.onended =
          resolve;

        source.onerror =
          reject;

        source.start(0);
      }
    );
  } finally {
    await ctx.close();
  }
}

/* =========================================================
   BROWSER TTS FALLBACK
========================================================= */

function browserSpeak(
  text,
  language,
  volume = 1
) {
  return new Promise(
    (resolve, reject) => {
      if (
        !(
          "speechSynthesis" in
          window
        )
      ) {
        reject(
          new Error(
            "Browser speech synthesis is unavailable."
          )
        );

        return;
      }

      window.speechSynthesis.cancel();

      const utterance =
        new SpeechSynthesisUtterance(
          text
        );

      utterance.lang =
        SPEECH_CODES[
          language
        ] || "en-IN";

      utterance.rate =
        0.88;

      utterance.pitch =
        1;

      utterance.volume =
        Math.min(
          1,
          Math.max(
            0.1,
            Number(volume) || 1
          )
        );

      utterance.onend =
        resolve;

      utterance.onerror =
        () => {
          reject(
            new Error(
              `Browser voice is unavailable for ${language}.`
            )
          );
        };

      window.speechSynthesis.speak(
        utterance
      );
    }
  );
}

/* =========================================================
   MAIN TTS
========================================================= */

async function speak(
  text,
  language,
  speaker,
  volume
) {
  const value =
    cleanText(text);

  if (!value) {
    return;
  }

  /*
    First try Sarvam.
  */

  if (
    navigator.onLine &&
    SARVAM_TTS_LANGUAGES.has(
      language
    )
  ) {
    try {
      const data =
        await api(
          "/tts",
          {
            text: value,
            language,
            speaker
          }
        );

      if (
        data?.audio_base64
      ) {
        await playAudio(
          data,
          volume
        );

        return "Sarvam";
      }
    } catch (
      error
    ) {
      console.warn(
        "Sarvam TTS failed:",
        error
      );
    }
  }

  /*
    Browser fallback.
  */

  await browserSpeak(
    value,
    language,
    volume
  );

  return "Browser";
}

/* =========================================================
   SPEECH RECOGNITION
========================================================= */

function createRecognizer(
  language,
  handlers
) {
  const Recognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!Recognition) {
    return null;
  }

  const recognition =
    new Recognition();

  recognition.lang =
    SPEECH_CODES[
      language
    ] || "en-IN";

  recognition.continuous =
    true;

  recognition.interimResults =
    true;

  recognition.maxAlternatives =
    1;

  recognition.onstart =
    handlers.onstart;

  recognition.onend =
    handlers.onend;

  recognition.onerror =
    handlers.onerror;

  recognition.onresult =
    handlers.onresult;

  return recognition;
}

/* =========================================================
   APP
========================================================= */

export default function App() {
  /* =======================================================
     TWO PEOPLE
  ======================================================= */

  const [person1Language, setPerson1Language] =
    useState("Telugu");

  const [person2Language, setPerson2Language] =
    useState("Hindi");

  /*
    Current speaker:
    1 = Person 1
    2 = Person 2
  */

  const [currentSpeaker, setCurrentSpeaker] =
    useState(1);

  /* =======================================================
     SPEAKERS
  ======================================================= */

  const [speaker1, setSpeaker1] =
    useState(
      DEFAULT_SPEAKERS.Hindi
    );

  const [speaker2, setSpeaker2] =
    useState(
      DEFAULT_SPEAKERS.Telugu
    );

  const [availableSpeakers, setAvailableSpeakers] =
    useState([
      "shubh",
      "aditya",
      "priya",
      "neha",
      "pooja",
      "roopa"
    ]);

  /* =======================================================
     VOLUME
  ======================================================= */

  const [volume, setVolume] =
    useState(1);

  /* =======================================================
     INPUT
  ======================================================= */

  const [mode, setMode] =
    useState("voice");

  const [text, setText] =
    useState("");

  const [liveTranscript, setLiveTranscript] =
    useState("");

  /* =======================================================
     OUTPUT
  ======================================================= */

  const [currentTranslation, setCurrentTranslation] =
    useState(null);

  const [history, setHistory] =
    useState([]);

  /* =======================================================
     CONVERSATION
  ======================================================= */

  const [conversationActive, setConversationActive] =
    useState(false);

  const [listening, setListening] =
    useState(false);

  const [processing, setProcessing] =
    useState(false);

  const [speaking, setSpeaking] =
    useState(false);

  /* =======================================================
     STATUS
  ======================================================= */

  const [online, setOnline] =
    useState(
      typeof navigator !==
        "undefined"
        ? navigator.onLine
        : true
    );

  const [, setStatus] =
    useState("Ready");

  const [error, setError] =
    useState("");

  /* =======================================================
     REFS
  ======================================================= */

  const recognitionRef =
    useRef(null);

  const activeRef =
    useRef(false);

  const processingRef =
    useRef(false);

  const speakingRef =
    useRef(false);

  const bufferRef =
    useRef("");

  const silenceRef =
    useRef(null);

  const restartRef =
    useRef(null);

  const conversationRunRef =
    useRef(0);

  const recognizerRunRef =
    useRef(0);

  /*
    Current side.
  */

  const currentSpeakerRef =
    useRef(1);

  /*
    Queue.
  */

  const queueRef =
    useRef([]);

  const queueRunningRef =
    useRef(false);

  /* =======================================================
     BROWSER SUPPORT
  ======================================================= */

  const speechSupported =
    Boolean(
      window.SpeechRecognition ||
      window.webkitSpeechRecognition
    );

  /* =======================================================
     ONLINE
  ======================================================= */

  useEffect(() => {
    const onlineHandler =
      () => {
        setOnline(true);

        setStatus(
          "Online · translation ready"
        );
      };

    const offlineHandler =
      () => {
        setOnline(false);

        setStatus(
          "Offline · type mode available"
        );
      };

    window.addEventListener(
      "online",
      onlineHandler
    );

    window.addEventListener(
      "offline",
      offlineHandler
    );

    return () => {
      window.removeEventListener(
        "online",
        onlineHandler
      );

      window.removeEventListener(
        "offline",
        offlineHandler
      );
    };
  }, []);

  /* =======================================================
     CURRENT LANGUAGES
  ======================================================= */

  const currentInputLanguage =
    currentSpeaker === 1
      ? person1Language
      : person2Language;

  const currentOutputLanguage =
    currentSpeaker === 1
      ? person2Language
      : person1Language;

  /* =======================================================
     LOAD TTS SPEAKERS
  ======================================================= */

  useEffect(() => {
    let cancelled =
      false;

    async function loadSpeakers() {
      const targetLanguages = [
        person1Language,
        person2Language
      ];

      const language =
        targetLanguages[
          currentSpeaker === 1
            ? 1
            : 0
        ];

      if (
        !SARVAM_TTS_LANGUAGES.has(
          language
        )
      ) {
        return;
      }

      try {
        if (!navigator.onLine) {
          return;
        }

        const data =
          await api(
            `/voices?language=${encodeURIComponent(
              language
            )}`,
            null,
            "GET"
          );

        if (
          cancelled
        ) {
          return;
        }

        if (
          Array.isArray(
            data?.speakers
          ) &&
          data.speakers.length
        ) {
          setAvailableSpeakers(
            data.speakers
          );
        }
      } catch (
        error
      ) {
        console.warn(
          "Speaker list unavailable:",
          error
        );
      }
    }

    loadSpeakers();

    return () => {
      cancelled = true;
    };
  }, [
    person1Language,
    person2Language,
    currentSpeaker
  ]);

  /* =======================================================
     UPDATE DEFAULT SPEAKERS
  ======================================================= */

  useEffect(() => {
    setSpeaker2(
      DEFAULT_SPEAKERS[
        person1Language
      ] || "shubh"
    );

    setSpeaker1(
      DEFAULT_SPEAKERS[
        person2Language
      ] || "shubh"
    );
  }, [
    person1Language,
    person2Language
  ]);

  /* =======================================================
     CLEANUP TIMERS
  ======================================================= */

  function cleanupTimers() {
    clearTimeout(
      silenceRef.current
    );

    clearTimeout(
      restartRef.current
    );
  }

  /* =======================================================
     STOP RECOGNITION
  ======================================================= */

  function stopRecognition() {
    clearTimeout(
      restartRef.current
    );

    try {
      recognitionRef.current?.stop();
    } catch {}

    setListening(false);
  }

  /* =======================================================
     NEXT PERSON
  ======================================================= */

  function moveToNextPerson() {
    const next =
      currentSpeakerRef.current ===
      1
        ? 2
        : 1;

    currentSpeakerRef.current =
      next;

    setCurrentSpeaker(
      next
    );

    bufferRef.current =
      "";

    setLiveTranscript("");

    return next;
  }

  /* =======================================================
     END CONVERSATION
  ======================================================= */

  function endConversation() {
    activeRef.current =
      false;

    processingRef.current =
      false;

    speakingRef.current =
      false;

    conversationRunRef.current +=
      1;

    recognizerRunRef.current +=
      1;

    cleanupTimers();

    queueRef.current = [];

    queueRunningRef.current =
      false;

    try {
      recognitionRef.current?.stop();
    } catch {}

    recognitionRef.current =
      null;

    if (
      "speechSynthesis" in
      window
    ) {
      window.speechSynthesis.cancel();
    }

    bufferRef.current =
      "";

    setConversationActive(
      false
    );

    setListening(false);

    setProcessing(false);

    setSpeaking(false);

    setLiveTranscript("");

    setStatus(
      "Conversation ended"
    );
  }

  /* =======================================================
     TRANSLATE ONE SENTENCE
  ======================================================= */

  async function translateSentence(
    sentence,
    fromLanguage,
    toLanguage,
    outputSpeaker,
    shouldSpeak = true
  ) {
    const clean =
      cleanText(sentence);

    if (!clean) {
      return;
    }

    const run =
      conversationRunRef.current;

    processingRef.current =
      true;

    setProcessing(true);

    setError("");

    setStatus(
      `Translating ${fromLanguage} → ${toLanguage}…`
    );

    let result;

    try {
      if (!navigator.onLine) {
        throw new Error(
          "Translation requires an active backend connection."
        );
      }

      /*
        IMPORTANT:
        Only the current sentence is
        sent to the backend.
      */

      result =
        await api(
          "/translate",
          {
            text: clean,

            source_language:
              fromLanguage,

            target_language:
              toLanguage,

            simplify: false
          }
        );
    } catch (
      error
    ) {
      console.error(
        "Translation error:",
        error
      );

      setError(
        error?.message ||
          "Translation failed."
      );

      setStatus(
        "Translation failed"
      );

      processingRef.current =
        false;

      setProcessing(false);

      /*
        Continue conversation.
      */

      if (
        activeRef.current &&
        run ===
          conversationRunRef.current
      ) {
        const next =
          moveToNextPerson();

        setTimeout(() => {
          if (
            activeRef.current
          ) {
            startRecognitionForPerson(
              next
            );
          }
        }, 500);
      }

      return;
    }

    /*
      Ignore old requests.
    */

    if (
      !activeRef.current ||
      run !==
        conversationRunRef.current
    ) {
      processingRef.current =
        false;

      setProcessing(false);

      return;
    }

    const translated =
      cleanText(
        result?.translated
      );

    if (!translated) {
      setError(
        "The translation service returned an empty translation."
      );

      processingRef.current =
        false;

      setProcessing(false);

      return;
    }

    /*
      Current turn.
    */

    const item = {
      id:
        `${Date.now()}-${Math.random()}`,

      original: clean,

      translated,

      source:
        fromLanguage,

      target:
        toLanguage,

      speaker:
        fromLanguage,

      confidence:
        result?.confidence
    };

    /*
      Show only CURRENT translation.
    */

    setCurrentTranslation(
      item
    );

    /*
      Keep history separately.
    */

    setHistory(
      previous => [
        ...previous,
        item
      ]
    );

    setText("");

    setLiveTranscript("");

    /*
      Automatically speak only
      this translated sentence.
    */

    if (
      shouldSpeak &&
      translated
    ) {
      speakingRef.current =
        true;

      setSpeaking(true);

      setStatus(
        `Speaking ${toLanguage}…`
      );

      try {
        await speak(
          translated,
          toLanguage,
          outputSpeaker,
          volume
        );
      } catch (
        error
      ) {
        console.error(
          "TTS error:",
          error
        );

        setError(
          `Translation ready, but voice playback failed. ${
            error?.message || ""
          }`
        );
      }

      speakingRef.current =
        false;

      setSpeaking(false);
    }

    processingRef.current =
      false;

    setProcessing(false);

    /*
      Move to the OTHER PERSON.
    */

    if (
      activeRef.current &&
      run ===
        conversationRunRef.current
    ) {
      const next =
        moveToNextPerson();

      setStatus(
        `${next === 1 ? person1Language : person2Language} speaker's turn`
      );

      setTimeout(() => {
        if (
          activeRef.current &&
          !processingRef.current &&
          !speakingRef.current
        ) {
          startRecognitionForPerson(
            next
          );
        }
      }, 350);
    }
  }

  /* =======================================================
     QUEUE PROCESSOR
  ======================================================= */

  async function processQueue() {
    if (
      queueRunningRef.current
    ) {
      return;
    }

    queueRunningRef.current =
      true;

    try {
      while (
        queueRef.current.length >
          0 &&
        activeRef.current
      ) {
        const item =
          queueRef.current.shift();

        if (!item) {
          continue;
        }

        await translateSentence(
          item.text,
          item.fromLanguage,
          item.toLanguage,
          item.outputSpeaker,
          true
        );

        if (
          !activeRef.current
        ) {
          break;
        }
      }
    } finally {
      queueRunningRef.current =
        false;
    }
  }

  /* =======================================================
     QUEUE RECOGNIZED SENTENCE
  ======================================================= */

  function queueSentence(
    sentence,
    person
  ) {
    const clean =
      cleanText(sentence);

    if (!clean) {
      return;
    }

    const fromLanguage =
      person === 1
        ? person1Language
        : person2Language;

    const toLanguage =
      person === 1
        ? person2Language
        : person1Language;

    const outputSpeaker =
      person === 1
        ? speaker1
        : speaker2;

    queueRef.current.push({
      text: clean,

      fromLanguage,

      toLanguage,

      outputSpeaker
    });

    stopRecognition();

    processQueue();
  }

  /* =======================================================
     HANDLE SPEECH TEXT
  ======================================================= */

  function handleRecognizedText(
    recognizedText,
    person
  ) {
    const clean =
      cleanText(
        recognizedText
      );

    if (!clean) {
      return;
    }

    const {
      sentences,
      remainder
    } =
      splitCompletedSentences(
        clean
      );

    /*
      Punctuation detected.
    */

    if (
      sentences.length
    ) {
      bufferRef.current =
        remainder;

      setLiveTranscript(
        remainder
      );

      for (
        const sentence
        of sentences
      ) {
        queueSentence(
          sentence,
          person
        );
      }

      return;
    }

    /*
      Keep incomplete sentence.
    */

    bufferRef.current =
      clean;

    setLiveTranscript(
      clean
    );

    /*
      Silence-based sentence detection.

      This prevents tiny fragments from
      being translated immediately.
    */

    const words =
      clean
        .split(/\s+/)
        .filter(Boolean);

    clearTimeout(
      silenceRef.current
    );

    if (
      words.length >= 2 ||
      clean.length >= 8
    ) {
      silenceRef.current =
        setTimeout(() => {
          const pending =
            cleanText(
              bufferRef.current
            );

          if (
            !pending ||
            !activeRef.current ||
            processingRef.current ||
            speakingRef.current
          ) {
            return;
          }

          bufferRef.current =
            "";

          setLiveTranscript("");

          queueSentence(
            pending,
            person
          );
        }, 1200);
    }
  }

  /* =======================================================
     START RECOGNITION FOR PERSON
  ======================================================= */

  function startRecognitionForPerson(
    person
  ) {
    if (
      !activeRef.current ||
      processingRef.current ||
      speakingRef.current
    ) {
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {}

    const recognitionRun =
      recognizerRunRef.current +
      1;

    recognizerRunRef.current =
      recognitionRun;

    const language =
      person === 1
        ? person1Language
        : person2Language;

    currentSpeakerRef.current =
      person;

    setCurrentSpeaker(
      person
    );

    const recognition =
      createRecognizer(
        language,
        {
          onstart: () => {
            if (
              recognitionRun !==
              recognizerRunRef.current
            ) {
              return;
            }

            setListening(true);

            setStatus(
              `Person ${person} · speak in ${language}`
            );
          },

          onend: () => {
            if (
              recognitionRun !==
              recognizerRunRef.current
            ) {
              return;
            }

            setListening(false);

            /*
              Browser may stop recognition
              automatically.

              Restart only for the same
              active person.
            */

            if (
              !activeRef.current ||
              processingRef.current ||
              speakingRef.current
            ) {
              return;
            }

            restartRef.current =
              setTimeout(() => {
                if (
                  activeRef.current &&
                  !processingRef.current &&
                  !speakingRef.current
                ) {
                  startRecognitionForPerson(
                    currentSpeakerRef.current
                  );
                }
              }, 350);
          },

          onerror: event => {
            console.warn(
              "Speech recognition error:",
              event
            );

            if (
              event.error ===
                "aborted" ||
              event.error ===
                "no-speech"
            ) {
              return;
            }

            setError(
              `Microphone error: ${event.error}. You can use Type mode.`
            );
          },

          onresult: event => {
            if (
              recognitionRun !==
              recognizerRunRef.current
            ) {
              return;
            }

            let finalText =
              "";

            let interimText =
              "";

            for (
              let i =
                event.resultIndex;
              i <
                event.results.length;
              i += 1
            ) {
              const transcript =
                event.results[i][0]
                  ?.transcript || "";

              if (
                event.results[i]
                  .isFinal
              ) {
                finalText +=
                  `${transcript} `;
              } else {
                interimText +=
                  transcript;
              }
            }

            /*
              FINAL
            */

            if (
              finalText.trim()
            ) {
              const combined =
                cleanText(
                  `${bufferRef.current} ${finalText}`
                );

              handleRecognizedText(
                combined,
                person
              );
            }

            /*
              INTERIM

              Never translate interim text.
            */

            else if (
              interimText.trim()
            ) {
              setLiveTranscript(
                cleanText(
                  `${bufferRef.current} ${interimText}`
                )
              );
            }
          }
        }
      );

    if (!recognition) {
      setError(
        "Voice recognition is not available in this browser. Use Chrome or Edge, or use Type mode."
      );

      setStatus(
        "Type mode available"
      );

      return;
    }

    recognitionRef.current =
      recognition;

    try {
      recognition.start();
    } catch (
      error
    ) {
      console.warn(
        "Recognition start:",
        error
      );

      setTimeout(() => {
        if (
          activeRef.current &&
          !processingRef.current &&
          !speakingRef.current
        ) {
          try {
            recognition.start();
          } catch {}
        }
      }, 300);
    }
  }

  /* =======================================================
     START CONVERSATION
  ======================================================= */

  function startConversation() {
    setError("");

    setCurrentTranslation(
      null
    );

    setHistory([]);

    setText("");

    setLiveTranscript("");

    bufferRef.current =
      "";

    queueRef.current =
      [];

    queueRunningRef.current =
      false;

    conversationRunRef.current +=
      1;

    recognizerRunRef.current +=
      1;

    activeRef.current =
      true;

    processingRef.current =
      false;

    speakingRef.current =
      false;

    currentSpeakerRef.current =
      1;

    setCurrentSpeaker(1);

    setConversationActive(
      true
    );

    setMode("voice");

    setStatus(
      `Person 1 · speak in ${person1Language}`
    );

    setTimeout(() => {
      if (
        activeRef.current
      ) {
        startRecognitionForPerson(
          1
        );
      }
    }, 200);
  }

  /* =======================================================
     TEXT TRANSLATION
  ======================================================= */

  async function sendText() {
    const clean =
      cleanText(text);

    if (
      !clean ||
      processing
    ) {
      return;
    }

    setError("");

    /*
      Text mode follows the SAME
      two-person direction.

      Person 1:
      language 1 → language 2

      Person 2:
      language 2 → language 1
    */

    const fromLanguage =
      currentSpeaker === 1
        ? person1Language
        : person2Language;

    const toLanguage =
      currentSpeaker === 1
        ? person2Language
        : person1Language;

    const outputSpeaker =
      currentSpeaker === 1
        ? speaker1
        : speaker2;

    setText("");

    await translateSentence(
      clean,
      fromLanguage,
      toLanguage,
      outputSpeaker,
      true
    );
  }

  /* =======================================================
     SWAP PEOPLE
  ======================================================= */

  function swapLanguages() {
    if (
      conversationActive
    ) {
      return;
    }

    const old1 =
      person1Language;

    setPerson1Language(
      person2Language
    );

    setPerson2Language(
      old1
    );

    setCurrentTranslation(
      null
    );

    setHistory([]);

    setError("");
  }

  /* =======================================================
     CLEAR HISTORY
  ======================================================= */

  function clearHistory() {
    setHistory([]);

    setCurrentTranslation(
      null
    );
  }

  /* =======================================================
     CLEANUP
  ======================================================= */

  useEffect(() => {
    return () => {
      activeRef.current =
        false;

      processingRef.current =
        false;

      speakingRef.current =
        false;

      cleanupTimers();

      try {
        recognitionRef.current?.stop();
      } catch {}

      if (
        "speechSynthesis" in
        window
      ) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="app">

      <style>{`
        * { box-sizing: border-box; }

        html, body, #root {
          margin: 0;
          min-height: 100%;
        }

        body {
          font-family: Inter, ui-sans-serif, system-ui, -apple-system,
            BlinkMacSystemFont, "Segoe UI", sans-serif;
          background: #05082d;
          color: #ffffff;
        }

        button, select, textarea, input { font: inherit; }

        button {
          -webkit-tap-highlight-color: transparent;
        }

        /* =========================================================
           PREMIUM DARK / NEON BACKGROUND
        ========================================================= */

        .app {
          min-height: 100vh;
          position: relative;
          overflow: hidden;
          background:
            radial-gradient(circle at 50% -15%, rgba(104, 91, 255, .38), transparent 34%),
            radial-gradient(circle at 0% 48%, rgba(226, 42, 255, .18), transparent 28%),
            radial-gradient(circle at 100% 54%, rgba(0, 170, 255, .17), transparent 29%),
            linear-gradient(135deg, #05082d 0%, #090544 47%, #061d57 100%);
        }

        .app::before {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          opacity: .22;
          background-image: radial-gradient(rgba(142, 133, 255, .7) 1px, transparent 1px);
          background-size: 28px 28px;
          mask-image: linear-gradient(to bottom, black 0%, transparent 82%);
        }

        .app::after {
          content: "";
          position: absolute;
          left: -12%;
          right: -12%;
          top: 95px;
          height: 230px;
          pointer-events: none;
          opacity: .8;
          background:
            radial-gradient(ellipse at 18% 50%, transparent 0 13%, rgba(255, 43, 226, .65) 13.2% 13.55%, transparent 13.8%),
            radial-gradient(ellipse at 82% 42%, transparent 0 13%, rgba(22, 194, 255, .58) 13.2% 13.55%, transparent 13.8%);
          filter: blur(1px);
        }

        .shell {
          width: min(1240px, calc(100% - 32px));
          margin: auto;
          padding: 28px 0 40px;
          position: relative;
          z-index: 1;
        }

        /* =========================================================
           HEADER
        ========================================================= */

        .top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 30px;
        }

        .brand {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .logo {
          width: 48px;
          height: 48px;
          border-radius: 15px;
          display: grid;
          place-items: center;
          color: #fff;
          background: linear-gradient(145deg, #2edaff, #8d38ff);
          box-shadow: 0 0 35px rgba(103, 61, 255, .45);
        }

        .brand b {
          display: block;
          font-size: 20px;
          letter-spacing: -.04em;
        }

        .brand span {
          display: block;
          color: #a9b1dd;
          font-size: 11px;
          margin-top: 3px;
        }

        .network {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #aab2d8;
          font-size: 11px;
        }

        .network-icon {
          width: 31px;
          height: 31px;
          display: grid;
          place-items: center;
          border: 1px solid rgba(142, 130, 255, .3);
          border-radius: 10px;
          background: rgba(255, 255, 255, .045);
          color: #83dfff;
        }

        .network-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #4cffb1;
          box-shadow: 0 0 12px #4cffb1;
        }

        .network-dot.off {
          background: #ff5d83;
          box-shadow: 0 0 12px #ff5d83;
        }

        /* =========================================================
           HERO
        ========================================================= */

        .hero {
          text-align: center;
          margin: 10px auto 28px;
          max-width: 900px;
        }

        .eyebrow {
          color: #6ecaff;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: .20em;
          text-transform: uppercase;
        }

        .hero h1 {
          margin: 10px 0 13px;
          font-size: clamp(40px, 5.5vw, 64px);
          line-height: .98;
          letter-spacing: -.07em;
          background: linear-gradient(90deg, #48ddff, #8c7bff 50%, #ff69dc);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          text-shadow: 0 0 40px rgba(91, 92, 255, .18);
        }

        .hero p {
          max-width: 720px;
          margin: auto;
          color: #b7c0e7;
          font-size: 14px;
          line-height: 1.65;
        }

        /* =========================================================
           MAIN CARD
        ========================================================= */

        .card {
          overflow: hidden;
          background: rgba(8, 11, 55, .74);
          border: 1px solid rgba(151, 137, 255, .32);
          border-radius: 30px;
          box-shadow:
            0 35px 100px rgba(0, 0, 0, .48),
            0 0 70px rgba(91, 56, 255, .10),
            inset 0 1px rgba(255, 255, 255, .07);
          backdrop-filter: blur(24px);
        }

        /* =========================================================
           TWO PEOPLE LANGUAGE BAR
        ========================================================= */

        .peoplebar {
          display: grid;
          grid-template-columns: 1fr 58px 1fr;
          gap: 14px;
          padding: 18px;
          border-bottom: 1px solid rgba(255, 255, 255, .08);
          background: rgba(22, 25, 84, .55);
        }

        .personbox {
          padding: 14px 16px;
          border: 1px solid rgba(143, 132, 255, .27);
          border-radius: 17px;
          background: linear-gradient(135deg, rgba(63, 45, 144, .32), rgba(10, 28, 88, .45));
          transition: .2s ease;
          box-shadow: inset 0 1px rgba(255, 255, 255, .035);
        }

        .personbox:hover {
          border-color: rgba(126, 116, 255, .52);
          transform: translateY(-1px);
        }

        .personbox.active {
          border-color: #806dff;
          box-shadow:
            0 0 0 3px rgba(107, 97, 238, .10),
            0 0 35px rgba(114, 78, 255, .18);
        }

        .person-label {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #8e99c9;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: .14em;
          text-transform: uppercase;
          margin-bottom: 8px;
        }

        .person-label.active { color: #7b72ff; }

        .person-row {
          display: flex;
          align-items: center;
          gap: 9px;
        }

        .person-row select {
          flex: 1;
          border: 0;
          outline: 0;
          background: transparent;
          font-size: 15px;
          font-weight: 750;
          color: #f4f5ff;
          cursor: pointer;
        }

        .person-row select option,
        .control select option {
          background: #11154e;
          color: #fff;
        }

        .person-row select:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .person-icon {
          width: 31px;
          height: 31px;
          border-radius: 10px;
          display: grid;
          place-items: center;
          color: #9c91ff;
          background: rgba(121, 103, 255, .14);
          border: 1px solid rgba(139, 124, 255, .17);
        }

        .swap {
          width: 45px;
          height: 45px;
          margin: auto;
          border: 1px solid rgba(141, 129, 255, .38);
          border-radius: 50%;
          display: grid;
          place-items: center;
          color: #8c80ff;
          background: rgba(17, 20, 75, .82);
          cursor: pointer;
          transition: .25s ease;
          box-shadow: 0 8px 25px rgba(0, 0, 0, .18);
        }

        .swap:hover:not(:disabled) {
          transform: rotate(180deg);
          border-color: #907dff;
          box-shadow: 0 0 30px rgba(104, 80, 255, .25);
        }

        .swap:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        /* =========================================================
           ACTIVE TURN BAR
        ========================================================= */

        .turnbar {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          gap: 8px;
          padding: 12px;
          color: #9da7d1;
          font-size: 12px;
          border-bottom: 1px solid rgba(255, 255, 255, .07);
          background: rgba(5, 8, 43, .45);
        }

        .turn-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #5f688e;
        }

        .turn-dot.live {
          background: #ff4e91;
          box-shadow: 0 0 0 5px rgba(255, 78, 145, .10), 0 0 16px #ff4e91;
        }

        .turnbar strong { color: #eef0ff; }

        /* =========================================================
           WORKSPACE
        ========================================================= */

        .workspace {
          display: grid;
          grid-template-columns: 1fr 1fr;
          min-height: 540px;
        }

        .side {
          padding: 29px;
        }

        .right {
          border-left: 1px solid rgba(255, 255, 255, .08);
          background: rgba(3, 6, 34, .28);
        }

        .sidehead {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 17px;
        }

        .sidehead small {
          color: #8d97c4;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: .16em;
          text-transform: uppercase;
        }

        .status {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #929dc8;
          font-size: 11px;
        }

        .status i {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #566085;
        }

        .status.live i {
          background: #ff4f8b;
          box-shadow: 0 0 0 5px rgba(255, 79, 139, .10), 0 0 14px #ff4f8b;
        }

        /* =========================================================
           MODE
        ========================================================= */

        .mode {
          display: flex;
          gap: 3px;
          padding: 4px;
          border: 1px solid rgba(133, 123, 255, .25);
          border-radius: 12px;
          background: rgba(5, 8, 45, .58);
          margin-bottom: 10px;
        }

        .mode button {
          flex: 1;
          border: 0;
          border-radius: 9px;
          background: transparent;
          color: #8993be;
          padding: 9px 11px;
          font-size: 11px;
          cursor: pointer;
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 6px;
        }

        .mode button.active {
          background: linear-gradient(135deg, #7130e9, #4250db);
          color: #fff;
          font-weight: 750;
          box-shadow: 0 8px 22px rgba(82, 55, 220, .25);
        }

        /* =========================================================
           VOICE AREA
        ========================================================= */

        .voicearea {
          min-height: 365px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
        }

        .mic {
          width: 138px;
          height: 138px;
          border: 1px solid rgba(150, 113, 255, .75);
          border-radius: 50%;
          display: grid;
          place-items: center;
          position: relative;
          color: #fff;
          background:
            radial-gradient(circle at 50% 45%, #181959 0 38%, #5d20c9 43%, #a33bff 48%, #11134e 54%);
          box-shadow:
            0 0 0 11px rgba(117, 72, 255, .08),
            0 0 0 23px rgba(117, 72, 255, .045),
            0 0 58px rgba(160, 54, 255, .48);
          cursor: pointer;
          transition: .2s ease;
        }

        .mic:hover { transform: translateY(-3px) scale(1.01); }

        .mic:before,
        .mic:after {
          content: "";
          position: absolute;
          border: 1px solid rgba(116, 102, 255, .25);
          border-radius: 50%;
        }

        .mic:before { inset: -14px; }
        .mic:after { inset: -27px; border-color: rgba(45, 196, 255, .12); }

        .mic.active {
          background:
            radial-gradient(circle at 50% 45%, #24165b 0 36%, #761abf 43%, #ed2da7 49%, #14134d 55%);
          box-shadow:
            0 0 0 12px rgba(255, 61, 174, .08),
            0 0 0 25px rgba(255, 61, 174, .045),
            0 0 70px rgba(244, 45, 204, .58);
        }

        .mic.active:before {
          border-color: rgba(255, 103, 193, .42);
          animation: pulse 1.35s infinite;
        }

        @keyframes pulse {
          50% { transform: scale(1.08); opacity: .38; }
        }

        .voice-title {
          margin-top: 29px;
          font-size: 18px;
          font-weight: 800;
          letter-spacing: -.02em;
        }

        .voice-subtitle {
          margin-top: 7px;
          color: #858fbe;
          font-size: 12px;
        }

        /* =========================================================
           LIVE TRANSCRIPT
        ========================================================= */

        .transcript {
          width: 100%;
          min-height: 72px;
          margin-top: 17px;
          padding: 14px 15px;
          border: 1px solid rgba(128, 119, 255, .26);
          border-radius: 15px;
          background: rgba(10, 14, 61, .72);
          color: #dfe4ff;
          text-align: left;
          font-size: 13px;
          line-height: 1.6;
          box-shadow: inset 0 1px rgba(255,255,255,.03);
        }

        .transcript.placeholder { color: #707ba8; }

        /* =========================================================
           TEXT MODE
        ========================================================= */

        .typing { margin-top: 16px; }

        .typing textarea {
          width: 100%;
          min-height: 200px;
          resize: vertical;
          padding: 16px;
          border: 1px solid rgba(128, 119, 255, .30);
          border-radius: 17px;
          outline: 0;
          background: rgba(7, 11, 53, .74);
          color: #f5f6ff;
          font-size: 14px;
          line-height: 1.65;
        }

        .typing textarea::placeholder { color: #66719f; }

        .typing textarea:focus {
          border-color: #806eff;
          box-shadow: 0 0 0 3px rgba(128, 110, 255, .10), 0 0 30px rgba(97, 73, 255, .08);
        }

        .sendrow {
          display: flex;
          justify-content: flex-end;
          margin-top: 10px;
        }

        .send {
          border: 1px solid #8a73ff;
          border-radius: 12px;
          padding: 11px 17px;
          color: white;
          background: linear-gradient(135deg, #7430ee, #4050dc);
          display: flex;
          align-items: center;
          gap: 7px;
          font-weight: 750;
          font-size: 11px;
          cursor: pointer;
          box-shadow: 0 12px 28px rgba(70, 52, 215, .30);
        }

        .send:disabled {
          opacity: .45;
          cursor: not-allowed;
        }

        /* =========================================================
           CONTROLS
        ========================================================= */

        .controls {
          display: flex;
          align-items: center;
          gap: 13px;
          flex-wrap: wrap;
          padding-top: 16px;
          border-top: 1px solid rgba(255,255,255,.08);
        }

        .control {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #929cc5;
          font-size: 11px;
        }

        .control select {
          min-width: 120px;
          padding: 7px 9px;
          border: 1px solid rgba(135, 124, 255, .28);
          border-radius: 9px;
          background: #11164d;
          color: #eef0ff;
          outline: 0;
        }

        .control select:disabled { opacity: .55; }

        .volume { flex: 1; }

        .volume input {
          width: 105px;
          accent-color: #806eff;
          cursor: pointer;
        }

        .volume-value {
          min-width: 38px;
          color: #9b8dff;
          font-weight: 750;
        }

        .end {
          margin-left: auto;
          border: 1px solid rgba(255, 90, 124, .38);
          border-radius: 10px;
          padding: 8px 12px;
          color: #ff9bad;
          background: rgba(119, 25, 54, .27);
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 750;
          cursor: pointer;
        }

        /* =========================================================
           OUTPUT
        ========================================================= */

        .result {
          min-height: 440px;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }

        .empty {
          text-align: center;
          color: #7f89b4;
        }

        .emptyIcon {
          width: 68px;
          height: 68px;
          margin: 0 auto 17px;
          border-radius: 21px;
          display: grid;
          place-items: center;
          color: #9385ff;
          background: rgba(101, 84, 240, .12);
          border: 1px solid rgba(132, 119, 255, .20);
          box-shadow: 0 0 35px rgba(103, 76, 255, .10);
        }

        .empty b {
          display: block;
          color: #e1e5ff;
          font-size: 15px;
        }

        .empty span {
          display: block;
          max-width: 390px;
          margin: 8px auto;
          line-height: 1.65;
          font-size: 12px;
        }

        .bubble {
          padding: 17px 18px;
          border-radius: 18px;
          margin-bottom: 12px;
          border: 1px solid rgba(131, 121, 255, .16);
        }

        .sourcebubble {
          background: rgba(21, 27, 82, .58);
        }

        .targetbubble {
          background: linear-gradient(135deg, rgba(57, 36, 140, .68), rgba(14, 43, 112, .64));
          border-color: rgba(138, 122, 255, .24);
          box-shadow: 0 18px 45px rgba(52, 38, 170, .14);
        }

        .bubble small {
          color: #8792c0;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .13em;
          text-transform: uppercase;
        }

        .bubble p {
          margin: 8px 0 0;
          line-height: 1.65;
          word-break: break-word;
        }

        .sourcebubble p { color: #c5cce9; }

        .targetbubble p {
          color: #fff;
          font-size: 28px;
          font-weight: 750;
          letter-spacing: -.025em;
        }

        .play {
          margin-top: 14px;
          border: 1px solid rgba(142, 128, 255, .32);
          border-radius: 10px;
          padding: 8px 12px;
          color: #dcd7ff;
          background: rgba(255,255,255,.055);
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }

        .play:hover {
          background: rgba(255,255,255,.10);
          border-color: rgba(159, 145, 255, .55);
        }

        .confidence {
          padding: 5px 8px;
          border-radius: 8px;
          color: #65e2bd;
          background: rgba(37, 207, 164, .10);
          border: 1px solid rgba(37, 207, 164, .12);
          font-size: 10px;
          font-weight: 800;
        }

        .translation-meta {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        /* =========================================================
           ERROR
        ========================================================= */

        .error {
          margin-top: 12px;
          padding: 11px 13px;
          border: 1px solid rgba(255, 91, 123, .23);
          border-radius: 11px;
          color: #ff9cac;
          background: rgba(124, 23, 52, .18);
          font-size: 11px;
          line-height: 1.55;
        }

        /* =========================================================
           HISTORY
        ========================================================= */

        .history {
          padding: 18px 24px;
          border-top: 1px solid rgba(255,255,255,.08);
          background: rgba(4, 7, 39, .48);
        }

        .historyhead {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }

        .historyhead b {
          font-size: 13px;
          color: #e4e7ff;
        }

        .historyhead span {
          color: #7c87b1;
          font-size: 10px;
        }

        .clear {
          border: 0;
          background: transparent;
          color: #ff8ea4;
          font-size: 11px;
          cursor: pointer;
        }

        .historylist {
          max-height: 280px;
          overflow: auto;
          display: grid;
          gap: 8px;
        }

        .turn {
          padding: 13px 14px;
          border: 1px solid rgba(128, 119, 255, .15);
          border-radius: 14px;
          background: rgba(11, 16, 67, .64);
        }

        .turnmeta {
          color: #7d88b4;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: .1em;
          text-transform: uppercase;
        }

        .orig {
          margin-top: 6px;
          color: #9ea8ce;
          font-size: 12px;
        }

        .trans {
          margin-top: 5px;
          color: #fff;
          font-size: 15px;
          font-weight: 700;
          line-height: 1.55;
        }

        /* =========================================================
           FOOTER
        ========================================================= */

        .footer {
          padding-top: 17px;
          text-align: center;
          color: #68739e;
          font-size: 11px;
        }

        /* =========================================================
           MOBILE
        ========================================================= */

        @media (max-width: 820px) {
          .shell {
            width: calc(100% - 18px);
            padding-top: 15px;
          }

          .network { display: none; }

          .peoplebar {
            grid-template-columns: 1fr;
          }

          .swap {
            transform: rotate(90deg);
          }

          .swap:hover:not(:disabled) {
            transform: rotate(270deg);
          }

          .workspace {
            grid-template-columns: 1fr;
          }

          .right {
            border-left: 0;
            border-top: 1px solid rgba(255,255,255,.08);
          }

          .end {
            width: 100%;
            margin-left: 0;
            justify-content: center;
          }
        }

        @media (max-width: 480px) {
          .side { padding: 20px; }

          .hero h1 { font-size: 36px; }

          .hero p { font-size: 12px; }

          .mic {
            width: 112px;
            height: 112px;
          }

          .targetbubble p { font-size: 22px; }

          .volume {
            width: 100%;
          }
        }

      `}</style>

      <div className="shell">

        {/* =================================================
            HEADER
        ================================================= */}

        <header className="top">

          <div className="brand">

            <div className="logo">
              <Languages
                size={21}
              />
            </div>

            <div>

              <b>
                BhashaLearn
              </b>

              <span>
                Speak. Translate. Understand.
              </span>

            </div>

          </div>

          <div className="network">

            <div className="network-icon">

              {online ? (
                <Wifi size={14} />
              ) : (
                <WifiOff size={14} />
              )}

            </div>

            <i
              className={`network-dot ${
                online
                  ? ""
                  : "off"
              }`}
            />

            {online
              ? "Online · translation ready"
              : "Offline · type mode available"}

          </div>

        </header>

        {/* =================================================
            HERO
        ================================================= */}

        <section className="hero">

          <div className="eyebrow">
            LIVE INTERMEDIARY
          </div>

          <h1>
            Talk naturally.
            <br />
            Understand each other.
          </h1>

          <p>
            Two people. Two languages.
            One microphone. Speak naturally
            and BhashaLearn translates each
            sentence for the other person.
          </p>

        </section>

        {/* =================================================
            MAIN CARD
        ================================================= */}

        <section className="card">

          {/* =================================================
              PEOPLE LANGUAGE SELECTION
          ================================================= */}

          <div className="peoplebar">

            {/* PERSON 1 */}

            <div
              className={`personbox ${
                currentSpeaker === 1 &&
                conversationActive
                  ? "active"
                  : ""
              }`}
            >

              <div
                className={`person-label ${
                  currentSpeaker === 1 &&
                  conversationActive
                    ? "active"
                    : ""
                }`}
              >

                <UserRound
                  size={12}
                />

                Person 1

              </div>

              <div className="person-row">

                <div className="person-icon">
                  <Languages
                    size={15}
                  />
                </div>

                <select
                  value={
                    person1Language
                  }
                  disabled={
                    conversationActive
                  }
                  onChange={event =>
                    setPerson1Language(
                      event.target.value
                    )
                  }
                >

                  {LANGUAGES.map(
                    language => (
                      <option
                        key={
                          language
                        }
                        value={
                          language
                        }
                      >
                        {language}
                      </option>
                    )
                  )}

                </select>

              </div>

            </div>

            {/* SWAP */}

            <button
              className="swap"
              disabled={
                conversationActive
              }
              onClick={
                swapLanguages
              }
              title="Swap languages"
            >

              <ArrowLeftRight
                size={17}
              />

            </button>

            {/* PERSON 2 */}

            <div
              className={`personbox ${
                currentSpeaker === 2 &&
                conversationActive
                  ? "active"
                  : ""
              }`}
            >

              <div
                className={`person-label ${
                  currentSpeaker === 2 &&
                  conversationActive
                    ? "active"
                    : ""
                }`}
              >

                <UserRound
                  size={12}
                />

                Person 2

              </div>

              <div className="person-row">

                <div className="person-icon">
                  <Languages
                    size={15}
                  />
                </div>

                <select
                  value={
                    person2Language
                  }
                  disabled={
                    conversationActive
                  }
                  onChange={event =>
                    setPerson2Language(
                      event.target.value
                    )
                  }
                >

                  {LANGUAGES.map(
                    language => (
                      <option
                        key={
                          language
                        }
                        value={
                          language
                        }
                      >
                        {language}
                      </option>
                    )
                  )}

                </select>

              </div>

            </div>

          </div>

          {/* =================================================
              TURN STATUS
          ================================================= */}

          <div className="turnbar">

            <span
              className={`turn-dot ${
                listening
                  ? "live"
                  : ""
              }`}
            />

            {conversationActive ? (
              <>
                <strong>
                  Person{" "}
                  {currentSpeaker}
                </strong>

                {" · "}

                Speak in{" "}
                <strong>
                  {currentInputLanguage}
                </strong>

                {" · "}

                App will speak{" "}
                <strong>
                  {currentOutputLanguage}
                </strong>
              </>
            ) : (
              <>
                Select two languages and
                start the conversation
              </>
            )}

          </div>

          {/* =================================================
              WORKSPACE
          ================================================= */}

          <div className="workspace">

            {/* =================================================
                INPUT
            ================================================= */}

            <section className="side">

              <div className="sidehead">

                <small>
                  Person{" "}
                  {currentSpeaker} input
                </small>

                <div
                  className={`status ${
                    listening
                      ? "live"
                      : ""
                  }`}
                >

                  <i />

                  {listening
                    ? "Listening"
                    : processing
                    ? "Translating"
                    : speaking
                    ? "Speaking"
                    : conversationActive
                    ? "Waiting"
                    : "Ready"}

                </div>

              </div>

              {/* MODE */}

              <div className="mode">

                <button
                  className={
                    mode === "voice"
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    setMode(
                      "voice"
                    )
                  }
                >

                  <Mic
                    size={12}
                  />

                  Voice

                </button>

                <button
                  className={
                    mode === "text"
                      ? "active"
                      : ""
                  }
                  onClick={() => {

                    if (
                      conversationActive
                    ) {
                      endConversation();
                    }

                    setMode(
                      "text"
                    );

                  }}
                >

                  <Keyboard
                    size={12}
                  />

                  Type

                </button>

              </div>

              {/* =================================================
                  VOICE
              ================================================= */}

              {mode === "voice" ? (

                <div className="voicearea">

                  <button
                    className={`mic ${
                      conversationActive
                        ? "active"
                        : ""
                    }`}
                    onClick={
                      conversationActive
                        ? endConversation
                        : startConversation
                    }
                    aria-label={
                      conversationActive
                        ? "End conversation"
                        : "Start conversation"
                    }
                  >

                    {conversationActive ? (
                      <MicOff
                        size={40}
                      />
                    ) : (
                      <Mic
                        size={40}
                      />
                    )}

                  </button>

                  <div className="voice-title">

                    {conversationActive
                      ? processing
                        ? "Translating…"
                        : speaking
                        ? "Speaking translation…"
                        : `Person ${currentSpeaker}'s turn`
                      : "Tap once to start"}

                  </div>

                  <div className="voice-subtitle">

                    {conversationActive
                      ? `${currentInputLanguage} → ${currentOutputLanguage}`
                      : "One click starts the two-person conversation."}

                  </div>

                  <div
                    className={`transcript ${
                      liveTranscript
                        ? ""
                        : "placeholder"
                    }`}
                  >

                    {liveTranscript ||
                      "Live transcript will appear here."}

                  </div>

                </div>

              ) : (

                /* =================================================
                   TYPE MODE
                ================================================= */

                <div className="typing">

                  <textarea
                    value={text}
                    onChange={event =>
                      setText(
                        event.target.value
                      )
                    }
                    placeholder={`Type what Person ${currentSpeaker} says in ${currentInputLanguage}…`}
                    onKeyDown={event => {

                      if (
                        (event.ctrlKey ||
                          event.metaKey) &&
                        event.key ===
                          "Enter"
                      ) {

                        event.preventDefault();

                        sendText();

                      }

                    }}
                  />

                  <div className="sendrow">

                    <button
                      className="send"
                      onClick={
                        sendText
                      }
                      disabled={
                        !cleanText(
                          text
                        ) ||
                        processing
                      }
                    >

                      {processing ? (
                        <Loader2
                          size={15}
                        />
                      ) : (
                        <Send
                          size={15}
                        />
                      )}

                      {processing
                        ? "Translating…"
                        : `${currentInputLanguage} → ${currentOutputLanguage}`}

                    </button>

                  </div>

                </div>

              )}

              {/* =================================================
                  VOICE CONTROLS
              ================================================= */}

              <div className="controls">

                <div className="control">

                  <Volume2
                    size={14}
                  />

                  <select
                    value={
                      currentSpeaker ===
                      1
                        ? speaker1
                        : speaker2
                    }
                    onChange={event => {

                      if (
                        currentSpeaker ===
                        1
                      ) {
                        setSpeaker1(
                          event.target
                            .value
                        );
                      } else {
                        setSpeaker2(
                          event.target
                            .value
                        );
                      }

                    }}
                  >

                    {availableSpeakers.map(
                      voice => (
                        <option
                          key={
                            voice
                          }
                          value={
                            voice
                          }
                        >
                          {voice}
                        </option>
                      )
                    )}

                  </select>

                </div>

                <div className="control volume">

                  <Volume2
                    size={14}
                  />

                  <input
                    type="range"
                    min="0.5"
                    max="1.5"
                    step="0.05"
                    value={
                      volume
                    }
                    onChange={event =>
                      setVolume(
                        Number(
                          event.target
                            .value
                        )
                      )
                    }
                  />

                  <span className="volume-value">

                    {Math.round(
                      (volume /
                        1.5) *
                        100
                    )}
                    %

                  </span>

                </div>

                {conversationActive && (

                  <button
                    className="end"
                    onClick={
                      endConversation
                    }
                  >

                    <X
                      size={13}
                    />

                    End conversation

                  </button>

                )}

              </div>

              {/* =================================================
                  ERROR
              ================================================= */}

              {error && (

                <div className="error">
                  {error}
                </div>

              )}

              {!speechSupported &&
                mode === "voice" && (

                  <div className="error">

                    Voice recognition is not
                    supported by this browser.
                    Please use Chrome/Edge or
                    switch to Type mode.

                  </div>

              )}

            </section>

            {/* =================================================
                OUTPUT
            ================================================= */}

            <section className="side right">

              <div className="sidehead">

                <small>
                  {currentOutputLanguage}
                  {" "}output
                </small>

                <div className="status">

                  <i />

                  Automatic voice

                </div>

              </div>

              <div className="result">

                {!currentTranslation ? (

                  <div className="empty">

                    <div className="emptyIcon">

                      <MessageCircle
                        size={27}
                      />

                    </div>

                    <b>
                      Translation appears here
                    </b>

                    <span>

                      Person 1 speaks in{" "}
                      {person1Language}.
                      {" "}
                      Person 2 hears{" "}
                      {person2Language}.
                      {" "}
                      Then the direction
                      automatically switches.

                    </span>

                  </div>

                ) : (

                  <>

                    <div className="translation-meta">

                      <div className="status">

                        <i />

                        Current turn

                      </div>

                      {currentTranslation
                        .confidence && (

                        <div className="confidence">

                          {Math.round(
                            Number(
                              currentTranslation
                                .confidence
                            ) *
                              100
                          )}
                          %

                        </div>

                      )}

                    </div>

                    <div className="bubble sourcebubble">

                      <small>

                        Person{" "}
                        {currentTranslation
                          .source ===
                        person1Language
                          ? "1"
                          : "2"}

                        {" · "}

                        {
                          currentTranslation
                            .source
                        }

                      </small>

                      <p>

                        {
                          currentTranslation
                            .original
                        }

                      </p>

                    </div>

                    <div className="bubble targetbubble">

                      <small>

                        Person{" "}
                        {currentTranslation
                          .target ===
                        person1Language
                          ? "1"
                          : "2"}

                        {" · "}

                        {
                          currentTranslation
                            .target
                        }

                      </small>

                      <p>

                        {
                          currentTranslation
                            .translated
                        }

                      </p>

                      <button
                        className="play"
                        onClick={
                          async () => {

                            try {

                              setError("");

                              const voice =
                                currentTranslation
                                  .target ===
                                person1Language
                                  ? speaker2
                                  : speaker1;

                              await speak(
                                currentTranslation
                                  .translated,

                                currentTranslation
                                  .target,

                                voice,

                                volume
                              );

                            } catch (
                              error
                            ) {

                              setError(
                                error?.message ||
                                  "Voice playback failed."
                              );

                            }

                          }
                        }
                      >

                        <Volume2
                          size={14}
                        />

                        Play again

                      </button>

                    </div>

                  </>

                )}

              </div>

            </section>

          </div>

          {/* =================================================
              HISTORY
          ================================================= */}

          {history.length >
            0 && (

            <section className="history">

              <div className="historyhead">

                <div>

                  <b>
                    Conversation
                  </b>

                  <span>

                    {" · "}

                    {history.length}
                    {" "}
                    turn
                    {history.length !==
                    1
                      ? "s"
                      : ""}

                  </span>

                </div>

                <button
                  className="clear"
                  onClick={
                    clearHistory
                  }
                >

                  Clear

                </button>

              </div>

              <div className="historylist">

                {history.map(
                  (
                    item,
                    index
                  ) => (

                    <div
                      className="turn"
                      key={
                        item.id
                      }
                    >

                      <div className="turnmeta">

                        Turn{" "}
                        {index + 1}

                        {" · "}

                        {
                          item.source
                        }

                        {" → "}

                        {
                          item.target
                        }

                      </div>

                      <div className="orig">

                        {
                          item.original
                        }

                      </div>

                      <div className="trans">

                        {
                          item.translated
                        }

                      </div>

                    </div>

                  )
                )}

              </div>

            </section>

          )}

        </section>

        <div className="footer">

          BhashaLearn · Two-person
          multilingual speech conversion

        </div>

      </div>

    </div>
  );
}
