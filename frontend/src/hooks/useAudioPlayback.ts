/**
 * Play a base64 mp3 audio payload using expo-audio.
 */
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { useCallback, useEffect, useState } from "react";

export function useAudioPlayback() {
  const [uri, setUri] = useState<string | null>(null);
  const player = useAudioPlayer(uri ? { uri } : null);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  }, []);

  const playBase64 = useCallback(
    async (base64: string, ext: "mp3" | "wav" = "mp3") => {
      const fileUri = `${FileSystem.cacheDirectory}sourdate-tts-${Date.now()}.${ext}`;
      await FileSystem.writeAsStringAsync(fileUri, base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      setUri(fileUri);
      // Slight delay to let the player load the new uri
      setTimeout(() => {
        try {
          player.seekTo(0);
          player.play();
        } catch {}
      }, 80);
    },
    [player],
  );

  const stop = useCallback(() => {
    try {
      player.pause();
    } catch {}
  }, [player]);

  return { playBase64, stop, playing: status.playing, durationMs: status.duration };
}
