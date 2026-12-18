"use client";
import { AI_TIMEOUT_MS, fetchWithTimeout } from "@/lib/fetch-timeout";
import { useLocale, useTranslations } from "next-intl";

import React, { useState, useRef } from "react";
import { Mic, MicOff, Loader2 } from "lucide-react";
import { errorCopy } from "@/lib/errors/error-catalog";
import { toast } from "@/lib/toast";

interface VoiceRecorderButtonProps {
  onTranscript: (text: string) => void;
  className?: string;
}

export default function VoiceRecorderButton({
  onTranscript,
  className = "",
}: VoiceRecorderButtonProps) {
  const tx = useTranslations("Lesson");
  const locale = useLocale();
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const failed = (message: string, code: "audio.microphone" | "ai.unavailable" = "audio.microphone") =>
    toast.error(message, { description: errorCopy(code, locale).steps[0], report: { code, component: "VoiceRecorder" } });

  const startRecording = async () => {
    setStatusMessage("");

    // 1. المحاولة الأولى: التسجيل الصوتي وإرساله لـ Groq Whisper / ElevenLabs API
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        let mimeType = "audio/webm";
        if (typeof MediaRecorder !== "undefined") {
          if (MediaRecorder.isTypeSupported("audio/webm")) {
            mimeType = "audio/webm";
          } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
            mimeType = "audio/mp4";
          } else if (MediaRecorder.isTypeSupported("audio/ogg")) {
            mimeType = "audio/ogg";
          }
        }

        const mediaRecorder = new MediaRecorder(stream, { mimeType });
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach((track) => track.stop());
          setIsProcessing(true);
          setStatusMessage(tx("convertingSpeechToText"));

          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
          const formData = new FormData();
          formData.append("audio", audioBlob, "recording.webm");

          try {
            const res = await fetchWithTimeout("/api/notes/transcribe", {
              method: "POST",
              body: formData,
            }, AI_TIMEOUT_MS);

            if (!res.ok) throw new Error("API transcription failed");

            const data = await res.json();
            const text = data.transcript || data.text;
            if (text) {
              onTranscript(text);
              toast.success(tx("transcribed"));
            } else {
              throw new Error(tx("noSpeechWasRecognised"));
            }
          } catch (apiErr) {
            console.warn("Server STT API failed, falling back to Web Speech API:", apiErr);
            toast.info(tx("switchingToTheBrowserSOwn"));
            startWebSpeechFallback();
          } finally {
            setIsProcessing(false);
            setStatusMessage("");
          }
        };

        mediaRecorder.start(1000);
        setIsRecording(true);
        setStatusMessage(tx("recordingSpeakNow"));
        return;
      } catch (err) {
        // Refused, or there is no microphone: the browser's own recognition needs it as well.
        if (err instanceof DOMException && /NotAllowed|NotFound|NotReadable/.test(err.name)) {
          failed(errorCopy("audio.microphone", locale).title);
          return;
        }
        console.warn("getUserMedia failed, using Web Speech API fallback:", err);
      }
    }

    // 2. المحاولة البديلة المباشرة (Fallback): Web Speech API
    startWebSpeechFallback();
  };

  const startWebSpeechFallback = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      failed(tx("thisBrowserCanTRecordAudio"));
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "ar-EG";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || "";
        if (transcript) {
          onTranscript(transcript);
          toast.success(tx("speechAdded"));
        }
        setIsRecording(false);
        setStatusMessage("");
      };

      recognition.onerror = (e) => {
        console.error("Web Speech API error:", e);
        failed(tx("theAudioCouldNotBeCaptured"));
        setIsRecording(false);
        setStatusMessage("");
      };

      recognition.onend = () => {
        setIsRecording(false);
        setStatusMessage("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
      setStatusMessage(tx("listening"));
    } catch (e) {
      console.error("Speech Recognition start failed:", e);
      failed(tx("speechRecognitionCouldNotStart"));
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }
    setIsRecording(false);
  };

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={isRecording ? stopRecording : startRecording}
        disabled={isProcessing}
        className={`flex items-center gap-0.25 px-0.5 py-0.25 rounded-xl text-xs font-bold transition-all shadow-sm ${
          isRecording
            ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground animate-pulse"
            : isProcessing
            ? "bg-secondary text-muted-foreground cursor-wait"
            : "bg-primary hover:bg-primary/90 text-primary-foreground active:scale-95"
        }`}
      >
        {isProcessing ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            <span>{tx("processing")}</span>
          </>
        ) : isRecording ? (
          <>
            <MicOff size={14} />
            <span>{tx("stopRecording")}</span>
          </>
        ) : (
          <>
            <Mic size={14} />
            <span>{tx("record")}</span>
          </>
        )}
      </button>

      {statusMessage && (
        <span className="text-xs text-primary-readable font-medium animate-pulse">
          {statusMessage}
        </span>
      )}
    </div>
  );
}
