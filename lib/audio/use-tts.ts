"use client";
import { useSyncExternalStore } from "react";
import { getTtsServerState, getTtsState, subscribeTts, type TtsState } from "./tts-player";

export function useTts(): TtsState {
  return useSyncExternalStore(subscribeTts, getTtsState, getTtsServerState);
}
