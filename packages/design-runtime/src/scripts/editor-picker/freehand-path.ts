export const fitCubicBezierPath = function (
  this: unknown,
  points: readonly (readonly number[])[],
  tolerance: number,
  ..._unusedArgs: unknown[]
): number[] | null {
  const sampleXs: number[] = [];
  const sampleYs: number[] = [];
  for (const [x, y] of points)
    if (
      sampleXs.length === 0 ||
      x !== sampleXs[sampleXs.length - 1] ||
      y !== sampleYs[sampleYs.length - 1]
    ) {
      sampleXs.push(x);
      sampleYs.push(y);
    }
  const sampleCount: number = sampleXs.length;
  if (sampleCount < 2) return null;
  if (sampleCount === 2) return [sampleXs[0], sampleYs[0], sampleXs[1], sampleYs[1]];
  const normalizeVector = (
    x: number,
    y: number,
    ..._unusedVectorArgs: unknown[]
  ): [number, number] => {
    const length: number = Math.sqrt(x * x + y * y);
    return length > 0 ? [x / length, y / length] : [0, 0];
  };
  const pathCoordinates: number[] = [sampleXs[0], sampleYs[0]];
  const appendCurve = (
    firstControlX: number,
    firstControlY: number,
    secondControlX: number,
    secondControlY: number,
    endX: number,
    endY: number,
    ..._unusedCurveArgs: unknown[]
  ): void => {
    pathCoordinates.push(firstControlX, firstControlY, secondControlX, secondControlY, endX, endY);
  };
  const parameters: number[] = Array(sampleCount).fill(0);
  const toleranceSquared: number = tolerance * tolerance;
  const distanceBetweenSamples = (
    firstSample: number,
    secondSample: number,
    ..._unusedDistanceArgs: unknown[]
  ): number =>
    Math.sqrt(
      (sampleXs[firstSample] - sampleXs[secondSample]) ** 2 + (sampleYs[firstSample] - sampleYs[secondSample]) ** 2,
    );
  const getTangentTowards = (
    startIndex: number,
    endIndex: number,
    ..._unusedTangentArgs: unknown[]
  ): [number, number] => {
    const step: number = endIndex > startIndex ? 1 : -1;
    let tangentSampleIndex: number = startIndex + step;
    for (; tangentSampleIndex !== endIndex && distanceBetweenSamples(startIndex, tangentSampleIndex) < 4 * tolerance; )
      tangentSampleIndex += step;
    return normalizeVector(sampleXs[tangentSampleIndex] - sampleXs[startIndex], sampleYs[tangentSampleIndex] - sampleYs[startIndex]);
  };
  const solveControlPoints = (
    startIndex: number,
    endIndex: number,
    startTangentX: number,
    startTangentY: number,
    endTangentX: number,
    endTangentY: number,
    ..._unusedSolveArgs: unknown[]
  ): number[] => {
    const startX: number = sampleXs[startIndex];
    const startY: number = sampleYs[startIndex];
    const endX: number = sampleXs[endIndex];
    const endY: number = sampleYs[endIndex];
    let startTangentSquareSum: number = 0;
    let tangentProductSum: number = 0;
    let endTangentSquareSum: number = 0;
    let startResidualSum: number = 0;
    let endResidualSum: number = 0;
    for (let sampleIndex: number = startIndex; sampleIndex <= endIndex; sampleIndex++) {
      const t: number = parameters[sampleIndex - startIndex];
      const oneMinusT: number = 1 - t;
      const firstControlWeight: number = 3 * oneMinusT * oneMinusT * t;
      const secondControlWeight: number = 3 * oneMinusT * t * t;
      const startWeight: number = oneMinusT * oneMinusT * oneMinusT + firstControlWeight;
      const endWeight: number = secondControlWeight + t * t * t;
      const weightedStartX: number = startTangentX * firstControlWeight;
      const weightedStartY: number = startTangentY * firstControlWeight;
      const weightedEndX: number = endTangentX * secondControlWeight;
      const weightedEndY: number = endTangentY * secondControlWeight;
      const residualX: number =
        sampleXs[sampleIndex] - startX * startWeight - endX * endWeight;
      const residualY: number =
        sampleYs[sampleIndex] - startY * startWeight - endY * endWeight;
      startTangentSquareSum += weightedStartX * weightedStartX + weightedStartY * weightedStartY;
      tangentProductSum += weightedStartX * weightedEndX + weightedStartY * weightedEndY;
      endTangentSquareSum += weightedEndX * weightedEndX + weightedEndY * weightedEndY;
      startResidualSum += weightedStartX * residualX + weightedStartY * residualY;
      endResidualSum += weightedEndX * residualX + weightedEndY * residualY;
    }
    const determinant: number = startTangentSquareSum * endTangentSquareSum - tangentProductSum * tangentProductSum;
    let startHandleLength: number = 0;
    let endHandleLength: number = 0;
    if (Math.abs(determinant) > 1e-12) {
      startHandleLength = (startResidualSum * endTangentSquareSum - endResidualSum * tangentProductSum) / determinant;
      endHandleLength = (startTangentSquareSum * endResidualSum - tangentProductSum * startResidualSum) / determinant;
    } else {
      if (Math.abs(startTangentSquareSum + tangentProductSum) > 1e-12) {
        startHandleLength = endHandleLength = startResidualSum / (startTangentSquareSum + tangentProductSum);
      }
    }
    const chordX: number = endX - startX;
    const chordY: number = endY - startY;
    const chordLength: number = Math.sqrt(
      chordX * chordX + chordY * chordY,
    );
    if (
      startHandleLength < 1e-6 * chordLength ||
      endHandleLength < 1e-6 * chordLength ||
      startHandleLength * (startTangentX * chordX + startTangentY * chordY) -
        endHandleLength * (endTangentX * chordX + endTangentY * chordY) >
        chordLength * chordLength
    ) {
      startHandleLength = endHandleLength = chordLength / 3;
    }
    return [
      startX + startTangentX * startHandleLength,
      startY + startTangentY * startHandleLength,
      endX + endTangentX * endHandleLength,
      endY + endTangentY * endHandleLength,
    ];
  };
  const fitSegment = (
    startIndex: number,
    endIndex: number,
    startTangentX: number,
    startTangentY: number,
    endTangentX: number,
    endTangentY: number,
    ..._unusedFitArgs: unknown[]
  ): void => {
    const startX: number = sampleXs[startIndex];
    const startY: number = sampleYs[startIndex];
    const endX: number = sampleXs[endIndex];
    const endY: number = sampleYs[endIndex];
    if (endIndex - startIndex === 1) {
      const chordLength: number = Math.sqrt(
        (endX - startX) * (endX - startX) +
          (endY - startY) * (endY - startY),
      );
      const [chordDirectionX, chordDirectionY] = normalizeVector(
        endX - startX,
        endY - startY,
      );
      const startHandleLength: number =
        (chordLength / 3) * Math.max(0.05, startTangentX * chordDirectionX + startTangentY * chordDirectionY);
      const endHandleLength: number =
        (chordLength / 3) *
        Math.max(0.05, -(endTangentX * chordDirectionX + endTangentY * chordDirectionY));
      appendCurve(
        startX + startTangentX * startHandleLength,
        startY + startTangentY * startHandleLength,
        endX + endTangentX * endHandleLength,
        endY + endTangentY * endHandleLength,
        endX,
        endY,
      );
      return;
    }
    parameters[0] = 0;
    for (let sampleIndex: number = startIndex + 1; sampleIndex <= endIndex; sampleIndex++)
      parameters[sampleIndex - startIndex] =
        parameters[sampleIndex - startIndex - 1] +
        Math.sqrt(
          (sampleXs[sampleIndex] - sampleXs[sampleIndex - 1]) ** 2 +
            (sampleYs[sampleIndex] - sampleYs[sampleIndex - 1]) ** 2,
        );
    for (let parameterIndex: number = 1; parameterIndex <= endIndex - startIndex; parameterIndex++)
      parameters[parameterIndex] =
        parameters[endIndex - startIndex] > 0
          ? parameters[parameterIndex] / parameters[endIndex - startIndex]
          : 0;
    let splitIndex: number = (startIndex + endIndex) >> 1;
    let previousMaxErrorSquared: number = 4 * toleranceSquared;
    for (let iteration: number = 0; iteration <= 4; iteration++) {
      const [firstControlX, firstControlY, secondControlX, secondControlY] = solveControlPoints(
        startIndex,
        endIndex,
        startTangentX,
        startTangentY,
        endTangentX,
        endTangentY,
      );
      let maxErrorSquared: number = 0;
      let worstSampleIndex: number = (startIndex + endIndex) >> 1;
      let parametersStayOrdered: boolean = true;
      for (
        let sampleIndex: number = startIndex + 1;
        sampleIndex < endIndex;
        sampleIndex++
      ) {
        const t: number = parameters[sampleIndex - startIndex];
        const oneMinusT: number = 1 - t;
        const firstControlWeight: number = 3 * oneMinusT * oneMinusT * t;
        const secondControlWeight: number = 3 * oneMinusT * t * t;
        const errorX: number =
          oneMinusT * oneMinusT * oneMinusT * startX +
          firstControlWeight * firstControlX +
          secondControlWeight * secondControlX +
          t * t * t * endX -
          sampleXs[sampleIndex];
        const errorY: number =
          oneMinusT * oneMinusT * oneMinusT * startY +
          firstControlWeight * firstControlY +
          secondControlWeight * secondControlY +
          t * t * t * endY -
          sampleYs[sampleIndex];
        if (errorX * errorX + errorY * errorY >= maxErrorSquared) {
          maxErrorSquared = errorX * errorX + errorY * errorY;
          worstSampleIndex = sampleIndex;
        }
        const velocityX: number =
          3 *
          (oneMinusT * oneMinusT * (firstControlX - startX) +
            2 * oneMinusT * t * (secondControlX - firstControlX) +
            t * t * (endX - secondControlX));
        const velocityY: number =
          3 *
          (oneMinusT * oneMinusT * (firstControlY - startY) +
            2 * oneMinusT * t * (secondControlY - firstControlY) +
            t * t * (endY - secondControlY));
        const accelerationX: number =
          6 *
          (oneMinusT * (secondControlX - 2 * firstControlX + startX) +
            t * (endX - 2 * secondControlX + firstControlX));
        const accelerationY: number =
          6 *
          (oneMinusT * (secondControlY - 2 * firstControlY + startY) +
            t * (endY - 2 * secondControlY + firstControlY));
        const newtonDenominator: number =
          velocityX * velocityX +
          velocityY * velocityY +
          errorX * accelerationX +
          errorY * accelerationY;
        const nextT: number =
          Math.abs(newtonDenominator) > 1e-9
            ? t -
              (errorX * velocityX + errorY * velocityY) / newtonDenominator
            : t;
        if (nextT <= parameters[sampleIndex - startIndex - 1] || nextT >= 1) {
          parametersStayOrdered = false;
        }
        parameters[sampleIndex - startIndex] = nextT;
      }
      if (maxErrorSquared < toleranceSquared) {
        appendCurve(firstControlX, firstControlY, secondControlX, secondControlY, endX, endY);
        return;
      }
      splitIndex = worstSampleIndex;
      if (maxErrorSquared >= previousMaxErrorSquared || !parametersStayOrdered) break;
      previousMaxErrorSquared = maxErrorSquared;
    }
    const [backwardTangentX, backwardTangentY] = getTangentTowards(splitIndex, startIndex);
    const [forwardTangentX, forwardTangentY] = getTangentTowards(splitIndex, endIndex);
    const [splitTangentX, splitTangentY] = normalizeVector(backwardTangentX - forwardTangentX, backwardTangentY - forwardTangentY);
    fitSegment(startIndex, splitIndex, startTangentX, startTangentY, splitTangentX, splitTangentY);
    fitSegment(splitIndex, endIndex, -splitTangentX, -splitTangentY, endTangentX, endTangentY);
  };
  const smoothAndFitSegment = (
    startIndex: number,
    endIndex: number,
    ..._unusedSmoothArgs: unknown[]
  ): void => {
    let [previousX, previousY] = [sampleXs[startIndex], sampleYs[startIndex]];
    for (let sampleIndex: number = startIndex + 1; sampleIndex < endIndex; sampleIndex++) {
      const [currentX, currentY] = [sampleXs[sampleIndex], sampleYs[sampleIndex]];
      if (
        distanceBetweenSamples(sampleIndex, sampleIndex + 1) < 4 * tolerance &&
        Math.sqrt((currentX - previousX) ** 2 + (currentY - previousY) ** 2) <
          4 * tolerance
      ) {
        sampleXs[sampleIndex] = (previousX + 2 * currentX + sampleXs[sampleIndex + 1]) / 4;
        sampleYs[sampleIndex] = (previousY + 2 * currentY + sampleYs[sampleIndex + 1]) / 4;
      }
      [previousX, previousY] = [currentX, currentY];
    }
    fitSegment(startIndex, endIndex, ...getTangentTowards(startIndex, endIndex), ...getTangentTowards(endIndex, startIndex));
  };
  let segmentStart: number = 0;
  const cornerCosine = (
    sampleIndex: number,
    ..._unusedCornerArgs: unknown[]
  ): number => {
    if (
      sampleIndex <= segmentStart ||
      sampleIndex + 1 >= sampleCount ||
      distanceBetweenSamples(sampleIndex, sampleIndex - 1) > 16 * tolerance ||
      distanceBetweenSamples(sampleIndex, sampleIndex + 1) > 16 * tolerance
    )
      return 1;
    let [previousIndex, nextIndex] = [sampleIndex - 1, sampleIndex + 1];
    for (; previousIndex > segmentStart && distanceBetweenSamples(sampleIndex, previousIndex) < 4 * tolerance; )
      previousIndex--;
    for (; nextIndex < sampleCount - 1 && distanceBetweenSamples(sampleIndex, nextIndex) < 4 * tolerance; ) nextIndex++;
    const [incomingX, incomingY] = normalizeVector(
      sampleXs[sampleIndex] - sampleXs[previousIndex],
      sampleYs[sampleIndex] - sampleYs[previousIndex],
    );
    const [outgoingX, outgoingY] = normalizeVector(
      sampleXs[nextIndex] - sampleXs[sampleIndex],
      sampleYs[nextIndex] - sampleYs[sampleIndex],
    );
    return incomingX * outgoingX + incomingY * outgoingY;
  };
  for (let sampleIndex: number = 1; sampleIndex + 1 < sampleCount; sampleIndex++) {
    const cosine: number = cornerCosine(sampleIndex);
    if (cosine < 0.5 && cosine <= cornerCosine(sampleIndex + 1)) {
      smoothAndFitSegment(segmentStart, sampleIndex);
      segmentStart = sampleIndex;
    }
  }
  smoothAndFitSegment(segmentStart, sampleCount - 1);
  return pathCoordinates;
};
export const serializeBezierPath = function (
  this: unknown,
  coordinates: readonly number[],
  decimals: number,
  ..._unusedArgs: unknown[]
): string {
  const roundingScale: number = Math.pow(10, decimals);
  const formatCoordinate = (
    coordinate: number,
    ..._unusedFormatArgs: unknown[]
  ): string => {
    let coordinateText: string = (Math.round(coordinate * roundingScale) / roundingScale).toFixed(decimals);
    if (coordinateText.indexOf(".") >= 0) {
      coordinateText = coordinateText.replace(/\.?0+$/, "");
    }
    return coordinateText === "-0" ? "0" : coordinateText;
  };
  let pathData: string = "M" + formatCoordinate(coordinates[0]) + " " + formatCoordinate(coordinates[1]);
  if (coordinates.length === 4)
    return pathData + " L" + formatCoordinate(coordinates[2]) + " " + formatCoordinate(coordinates[3]);
  for (let coordinateIndex: number = 2; coordinateIndex < coordinates.length; coordinateIndex++)
    pathData += ((coordinateIndex - 2) % 6 === 0 ? " C" : " ") + formatCoordinate(coordinates[coordinateIndex]);
  return pathData;
};

export function serializePolyline(
  this: unknown,
  points: readonly (readonly number[])[],
  originX: number,
  originY: number,
  scale?: number,
  ..._unusedArgs: unknown[]
): string {
  for (
    var scaleFactor: number = scale || 1, pathData: string = "", pointIndex: number = 0;
    pointIndex < points.length;
    pointIndex++
  )
    pathData +=
      (pointIndex === 0 ? "M" : "L") +
      Math.round((points[pointIndex][0] - originX) / scaleFactor) +
      " " +
      Math.round((points[pointIndex][1] - originY) / scaleFactor) +
      " ";
  return pathData.trim();
}

export const maxPathLength: number = 24e3;
export function simplifyPenPath(
  this: unknown,
  points: readonly (readonly number[])[],
  tolerance: number,
  ..._unusedArgs: unknown[]
): string {
  for (
    var toleranceValue: number = tolerance;
    toleranceValue > 0 && isFinite(toleranceValue) && toleranceValue <= 16 * tolerance;
    toleranceValue *= 2
  ) {
    var simplifiedPath: number[] | null = fitCubicBezierPath(points, toleranceValue);
    if (!simplifiedPath || simplifiedPath.length <= 4) break;
    if (!(simplifiedPath.length * 2 > maxPathLength)) {
      var reducedPath: string = serializeBezierPath(simplifiedPath, 1);
      if (reducedPath.length <= maxPathLength) return reducedPath;
    }
  }
  for (
    var polyline: string = serializePolyline(points, 0, 0), sampleStep: number = 2;
    polyline.length > 95e3;
    sampleStep++
  )
    polyline = serializePolyline(
      points.filter(function (
        this: unknown,
        top: readonly number[],
        pointIndex: number,
        ..._unusedNestedArgs: unknown[]
      ): boolean {
        return pointIndex % sampleStep === 0 || pointIndex === points.length - 1;
      }),
      0,
      0,
    );
  return polyline;
}
