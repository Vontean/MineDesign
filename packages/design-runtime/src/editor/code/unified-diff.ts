/** Restored application module; prepare first, initialize in original order. */

/** 一条 diff 行及其标记。 */
interface DiffScriptLine {
  tag: " " | "+" | "-";
  line: string;
}

function utf16SafeSlice(
  text: string,
  start: number,
  end?: number,
): string {
  let sliceStart = end === undefined ? 0 : start,
    sliceEnd = end === undefined ? start : end;
  if (sliceEnd >= text.length) return text.slice(sliceStart);
  if (sliceEnd <= 0) return "";
  let lastCode = text.charCodeAt(sliceEnd - 1);
  lastCode >= 55296 && lastCode <= 56319 && sliceEnd--;
  return text.slice(sliceStart, sliceEnd);
}
function diffLines(oldLines: string[], newLines: string[]): DiffScriptLine[] {
  let oldLength = oldLines.length,
    newLength = newLines.length,
    maxEdits = oldLength + newLength,
    offset = maxEdits,
    furthestX = new Int32Array(2 * maxEdits + 1),
    trace: Int32Array[] = [],
    editCount = -1;
  e: for (let index = 0; index <= maxEdits; index++) {
    trace.push(furthestX.slice());
    for (let diagonal = -index; diagonal <= index; diagonal += 2) {
      let x =
          diagonal === -index ||
          (diagonal !== index &&
            furthestX[offset + diagonal - 1] < furthestX[offset + diagonal + 1])
            ? furthestX[offset + diagonal + 1]
            : furthestX[offset + diagonal - 1] + 1,
        y = x - diagonal;
      for (
        ;
        x < oldLength &&
        y < newLength &&
        oldLines[x] === newLines[y];

      ) {
        x++;
        y++;
      }
      furthestX[offset + diagonal] = x;
      if (x >= oldLength && y >= newLength) {
        editCount = index;
        break e;
      }
    }
  }
  let script: DiffScriptLine[] = [],
    oldIndex = oldLength,
    newIndex = newLength;
  for (let editStep = editCount; editStep > 0; editStep--) {
    let previousFurthest = trace[editStep],
      currentDiagonal = oldIndex - newIndex,
      isInsert =
        currentDiagonal === -editStep ||
        (currentDiagonal !== editStep &&
          previousFurthest[offset + currentDiagonal - 1] < previousFurthest[offset + currentDiagonal + 1]),
      previousDiagonal = isInsert ? currentDiagonal + 1 : currentDiagonal - 1,
      previousX = previousFurthest[offset + previousDiagonal],
      previousY = previousX - previousDiagonal;
    for (; oldIndex > previousX && newIndex > previousY; ) {
      script.push({
        tag: " ",
        line: oldLines[--oldIndex],
      });
      newIndex--;
    }
    isInsert
      ? script.push({
          tag: "+",
          line: newLines[--newIndex],
        })
      : script.push({
          tag: "-",
          line: oldLines[--oldIndex],
        });
  }
  for (; oldIndex > 0 && newIndex > 0; ) {
    script.push({
      tag: " ",
      line: oldLines[--oldIndex],
    });
    newIndex--;
  }
  for (; oldIndex > 0; )
    script.push({
      tag: "-",
      line: oldLines[--oldIndex],
    });
  for (; newIndex > 0; )
    script.push({
      tag: "+",
      line: newLines[--newIndex],
    });
  script.reverse();
  return script;
}
function formatUnifiedDiff(
  oldText: string,
  newText: string,
  contextLines = 5,
  maxLength = 2e4,
  withHunkHeaders = false,
): string {
  if (oldText === newText) return "";
  let diff = diffLines(
      oldText.split(`
`),
      newText.split(`
`),
    ),
    keepMask = new Uint8Array(diff.length);
  for (let lineIndex = 0; lineIndex < diff.length; lineIndex++)
    diff[lineIndex].tag !== " " && (keepMask[lineIndex] = 1);
  if (!keepMask.some(Boolean)) return "";
  for (let lineIndex = 0; lineIndex < diff.length; lineIndex++)
    if (diff[lineIndex].tag !== " ")
      for (
        let windowIndex = Math.max(0, lineIndex - contextLines);
        windowIndex <= Math.min(diff.length - 1, lineIndex + contextLines);
        windowIndex++
      )
        keepMask[windowIndex] = 1;
  let oldLineNumbers: number[] = [],
    newLineNumbers: number[] = [],
    oldLineNumber = 1,
    newLineNumber = 1;
  for (let entry of diff) {
    oldLineNumbers.push(oldLineNumber);
    newLineNumbers.push(newLineNumber);
    entry.tag !== "+" && oldLineNumber++;
    entry.tag !== "-" && newLineNumber++;
  }
  let outputLines: string[] = [],
    isInHunk = false,
    hunkStart = 0,
    hunkInsertAt = 0,
    insertHunkHeader = (hunkEnd: number): void => {
      let oldCount = 0,
        newCount = 0;
      for (let hunkLineIndex = hunkStart; hunkLineIndex <= hunkEnd; hunkLineIndex++) {
        diff[hunkLineIndex].tag !== "+" && oldCount++;
        diff[hunkLineIndex].tag !== "-" && newCount++;
      }
      outputLines.splice(
        hunkInsertAt,
        0,
        `@@ -${oldLineNumbers[hunkStart]},${oldCount} +${newLineNumbers[hunkStart]},${newCount} @@`,
      );
    };
  for (let lineIndex = 0; lineIndex < diff.length; lineIndex++) {
    if (!keepMask[lineIndex]) {
      isInHunk &&
        (withHunkHeaders ? insertHunkHeader(lineIndex - 1) : outputLines.push("  \u2026"),
        (isInHunk = false));
      continue;
    }
    isInHunk ||
      (withHunkHeaders && outputLines.length > 0 && outputLines.push(""),
      (hunkStart = lineIndex),
      (hunkInsertAt = outputLines.length));
    isInHunk = true;
    outputLines.push(diff[lineIndex].tag + " " + diff[lineIndex].line);
  }
  isInHunk && withHunkHeaders && insertHunkHeader(diff.length - 1);
  let output = outputLines.join(`
`);
  output.length > maxLength &&
    (output =
      utf16SafeSlice(output, maxLength - 15) +
      `
\u2026 (truncated)`);
  return output;
}
export {
  diffLines,
  formatUnifiedDiff,
  utf16SafeSlice,
};
