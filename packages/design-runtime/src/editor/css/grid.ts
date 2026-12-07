/** Restored application module; prepare first, initialize in original order. */

function splitGridTracks(value: string): string[] {
  let tracks: string[] = [],
    parenDepth = 0,
    text = "";
  for (let char of value) {
    char === "("
      ? parenDepth++
      : char === ")" && (parenDepth = Math.max(0, parenDepth - 1));
    parenDepth === 0 && /\s/.test(char)
      ? (text && tracks.push(text), (text = ""))
      : (text += char);
  }
  text && tracks.push(text);
  return tracks;
}
function parseEqualGridColumns(gridTemplate?: string | null | undefined): number | null {
  let trimmed = (gridTemplate ?? "").trim();
  if (!trimmed || /^none$/i.test(trimmed)) return null;
  let repeatMatch =
    /^repeat\(\s*(\d{1,3})\s*,\s*(?:minmax\(\s*0(?:px)?\s*,\s*1fr\s*\)|1fr)\s*\)$/i.exec(
      trimmed,
    );
  if (repeatMatch) {
    let count = parseInt(repeatMatch[1], 10);
    return count >= 1 ? count : null;
  }
  let tracks = splitGridTracks(trimmed);
  if (tracks.length === 0) return null;
  let toLowerCase = (track: string): string => track.toLowerCase(),
    firstTrack = toLowerCase(tracks[0]),
    compactFirstTrack = firstTrack.replace(/\s+/g, "");
  return /^(?:minmax\(0(?:px)?,1fr\)|[\d.]+(?:px|fr|%|em|rem))$/.test(
    compactFirstTrack,
  ) &&
    tracks.every((track: string) => toLowerCase(track) === firstTrack)
    ? tracks.length
    : null;
}
function serializeEqualGridColumns(count: number): string {
  return `repeat(${Math.max(1, Math.round(count))}, minmax(0, 1fr))`;
}
export {
  parseEqualGridColumns,
  serializeEqualGridColumns,
  splitGridTracks,
};
