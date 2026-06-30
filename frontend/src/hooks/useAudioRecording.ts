/**
 * Hook for recording audio with expo-audio.
 * Returns base64 + mimeType on stop. Handles permissions.
 */
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

export type RecordingResult = {
  base64: string;
  mimeType: string;
  durationMs: number;
};

export function useAudioRecording() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { granted } = await AudioModule.requestRecordingPermissionsAsync();
        setPermissionGranted(granted);
        if (granted) {
          await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
          });
        }
      } catch (e: any) {
        setError(String(e?.message ?? e));
        setPermissionGranted(false);
      }
    })();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (permissionGranted === false) {
      setError("Permission micro refusée");
      return;
    }
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (e: any) {
      setError(String(e?.message ?? e));
    }
  }, [recorder, permissionGranted]);

  const stop = useCallback(async (): Promise<RecordingResult | null> => {
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) return null;
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const mimeType = Platform.OS === "web" ? "audio/webm" : "audio/m4a";
      return {
        base64,
        mimeType,
        durationMs: state.durationMillis ?? 0,
      };
    } catch (e: any) {
      setError(String(e?.message ?? e));
      return null;
    }
  }, [recorder, state.durationMillis]);

  return {
    start,
    stop,
    isRecording: state.isRecording,
    durationMs: state.durationMillis ?? 0,
    metering: state.metering,
    permissionGranted,
    error,
  };
}
