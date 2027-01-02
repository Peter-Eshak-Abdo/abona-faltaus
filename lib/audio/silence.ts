// 0.1 s of silence (8 kHz, 8-bit PCM WAV), played inside the tap to unlock the element on iOS.
let silentUri: string | null = null;
export function silentWav(): string {
  if (silentUri) return silentUri;
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (o: number, t: string) => [...t].forEach((c, k) => view.setUint8(o + k, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8-bit silence is the midpoint
  silentUri = `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
  return silentUri;
}
