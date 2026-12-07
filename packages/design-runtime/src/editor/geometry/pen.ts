import type { Rectangle } from "../../contracts/geometry";

/** 手绘笔迹点：move 为 true 表示新笔画的起点。 */
export interface PenPoint {
  move: boolean;
  x: number;
  y: number;
}


/**
 * 把手绘采样点拟合成平滑的三次贝塞尔曲线。
 * 返回 [x0, y0, (c1x, c1y, c2x, c2y, x, y)…]：只有两个不同点时是直线 [x0, y0, x1, y1]；
 * 去重后少于两个点时返回 null。tolerance 是允许的拟合误差（像素）。
 */
export function fitPenCurve(points: ReadonlyArray<readonly [number, number]>, tolerance: number): number[] | null {
  let xs: number[] = [],
    ys: number[] = [];
  for (let [pointX, pointY] of points)
    (xs.length === 0 ||
      pointX !== xs[xs.length - 1] ||
      pointY !== ys[ys.length - 1]) &&
      (xs.push(pointX), ys.push(pointY));
  let length = xs.length;
  if (length < 2) return null;
  if (length === 2) return [xs[0], ys[0], xs[1], ys[1]];
  let normalize = (dx: number, dy: number): [number, number] => {
      let magnitude = Math.sqrt(dx * dx + dy * dy);
      return magnitude > 0 ? [dx / magnitude, dy / magnitude] : [0, 0];
    },
    curveCoords = [xs[0], ys[0]],
    emitSegment = (
      control1X: number,
      control1Y: number,
      control2X: number,
      control2Y: number,
      endX: number,
      endY: number,
    ): void => {
      curveCoords.push(control1X, control1Y, control2X, control2Y, endX, endY);
    },
    parameters = new Array<number>(length).fill(0),
    squaredTolerance = tolerance * tolerance,
    distanceBetween = (indexA: number, indexB: number): number =>
      Math.sqrt(
        (xs[indexA] - xs[indexB]) ** 2 +
          (ys[indexA] - ys[indexB]) ** 2,
      ),
    tangentBetween = (fromIndex: number, toIndex: number): [number, number] => {
      let step = toIndex > fromIndex ? 1 : -1,
        probeIndex = fromIndex + step;
      for (; probeIndex !== toIndex && distanceBetween(fromIndex, probeIndex) < 4 * tolerance; )
        probeIndex += step;
      return normalize(
        xs[probeIndex] - xs[fromIndex],
        ys[probeIndex] - ys[fromIndex],
      );
    },
    fitHandleLengths = (
      first: number,
      last: number,
      leftTangentX: number,
      leftTangentY: number,
      rightTangentX: number,
      rightTangentY: number,
    ): [number, number, number, number] => {
      let startX = xs[first],
        startY = ys[first],
        lastX = xs[last],
        lastY = ys[last],
        sumLeftLeft = 0,
        sumLeftRight = 0,
        sumRightRight = 0,
        sumLeftResidual = 0,
        sumRightResidual = 0;
      for (let pointIndex = first; pointIndex <= last; pointIndex++) {
        let t = parameters[pointIndex - first],
          oneMinusT = 1 - t,
          leftBasis = 3 * oneMinusT * oneMinusT * t,
          rightBasis = 3 * oneMinusT * t * t,
          startWeight = oneMinusT * oneMinusT * oneMinusT + leftBasis,
          endWeight = rightBasis + t * t * t,
          leftScaledX = leftTangentX * leftBasis,
          leftScaledY = leftTangentY * leftBasis,
          rightScaledX = rightTangentX * rightBasis,
          rightScaledY = rightTangentY * rightBasis,
          residualX =
            xs[pointIndex] - startX * startWeight - lastX * endWeight,
          residualY =
            ys[pointIndex] - startY * startWeight - lastY * endWeight;
        sumLeftLeft += leftScaledX * leftScaledX + leftScaledY * leftScaledY;
        sumLeftRight += leftScaledX * rightScaledX + leftScaledY * rightScaledY;
        sumRightRight += rightScaledX * rightScaledX + rightScaledY * rightScaledY;
        sumLeftResidual += leftScaledX * residualX + leftScaledY * residualY;
        sumRightResidual += rightScaledX * residualX + rightScaledY * residualY;
      }
      let determinant = sumLeftLeft * sumRightRight - sumLeftRight * sumLeftRight,
        leftAlpha = 0,
        rightAlpha = 0;
      Math.abs(determinant) > 1e-12
        ? ((leftAlpha = (sumLeftResidual * sumRightRight - sumRightResidual * sumLeftRight) / determinant),
          (rightAlpha = (sumLeftLeft * sumRightResidual - sumLeftRight * sumLeftResidual) / determinant))
        : Math.abs(sumLeftLeft + sumLeftRight) > 1e-12 &&
          (leftAlpha = rightAlpha = sumLeftResidual / (sumLeftLeft + sumLeftRight));
      let chordDx = lastX - startX,
        chordDy = lastY - startY,
        chordLength = Math.sqrt(chordDx * chordDx + chordDy * chordDy);
      (leftAlpha < 1e-6 * chordLength ||
        rightAlpha < 1e-6 * chordLength ||
        leftAlpha * (leftTangentX * chordDx + leftTangentY * chordDy) -
          rightAlpha * (rightTangentX * chordDx + rightTangentY * chordDy) >
          chordLength * chordLength) &&
        (leftAlpha = rightAlpha = chordLength / 3);
      return [
        startX + leftTangentX * leftAlpha,
        startY + leftTangentY * leftAlpha,
        lastX + rightTangentX * rightAlpha,
        lastY + rightTangentY * rightAlpha,
      ];
    },
    fitSegment = (
      first: number,
      last: number,
      leftTangentX: number,
      leftTangentY: number,
      rightTangentX: number,
      rightTangentY: number,
    ): void => {
      let startX = xs[first],
        startY = ys[first],
        lastX = xs[last],
        lastY = ys[last];
      if (last - first === 1) {
        let segmentLength = Math.sqrt(
            (lastX - startX) * (lastX - startX) +
              (lastY - startY) * (lastY - startY),
          ),
          [directionX, directionY] = normalize(
            lastX - startX,
            lastY - startY,
          ),
          leftHandle =
            (segmentLength / 3) *
            Math.max(0.05, leftTangentX * directionX + leftTangentY * directionY),
          rightHandle =
            (segmentLength / 3) *
            Math.max(0.05, -(rightTangentX * directionX + rightTangentY * directionY));
        emitSegment(
          startX + leftTangentX * leftHandle,
          startY + leftTangentY * leftHandle,
          lastX + rightTangentX * rightHandle,
          lastY + rightTangentY * rightHandle,
          lastX,
          lastY,
        );
        return;
      }
      parameters[0] = 0;
      for (let pointIndex = first + 1; pointIndex <= last; pointIndex++)
        parameters[pointIndex - first] =
          parameters[pointIndex - first - 1] +
          Math.sqrt(
            (xs[pointIndex] - xs[pointIndex - 1]) ** 2 +
              (ys[pointIndex] - ys[pointIndex - 1]) ** 2,
          );
      for (let count = 1; count <= last - first; count++)
        parameters[count] =
          parameters[last - first] > 0
            ? parameters[count] / parameters[last - first]
            : 0;
      let splitIndex = (first + last) >> 1,
        previousError = 4 * squaredTolerance;
      for (let iteration = 0; iteration <= 4; iteration++) {
        let [control1X, control1Y, control2X, control2Y] = fitHandleLengths(
            first,
            last,
            leftTangentX,
            leftTangentY,
            rightTangentX,
            rightTangentY,
          ),
          maxError = 0,
          worstIndex = (first + last) >> 1,
          canReparameterize = true;
        for (
          let pointIndex = first + 1;
          pointIndex < last;
          pointIndex++
        ) {
          let t = parameters[pointIndex - first],
            oneMinusT = 1 - t,
            leftBasis = 3 * oneMinusT * oneMinusT * t,
            rightBasis = 3 * oneMinusT * t * t,
            errorX =
              oneMinusT * oneMinusT * oneMinusT * startX +
              leftBasis * control1X +
              rightBasis * control2X +
              t * t * t * lastX -
              xs[pointIndex],
            errorY =
              oneMinusT * oneMinusT * oneMinusT * startY +
              leftBasis * control1Y +
              rightBasis * control2Y +
              t * t * t * lastY -
              ys[pointIndex];
          errorX * errorX + errorY * errorY >= maxError &&
            ((maxError = errorX * errorX + errorY * errorY),
            (worstIndex = pointIndex));
          let firstDerivativeX =
              3 *
              (oneMinusT * oneMinusT * (control1X - startX) +
                2 * oneMinusT * t * (control2X - control1X) +
                t * t * (lastX - control2X)),
            firstDerivativeY =
              3 *
              (oneMinusT * oneMinusT * (control1Y - startY) +
                2 * oneMinusT * t * (control2Y - control1Y) +
                t * t * (lastY - control2Y)),
            secondDerivativeX =
              6 *
              (oneMinusT * (control2X - 2 * control1X + startX) +
                t * (lastX - 2 * control2X + control1X)),
            secondDerivativeY =
              6 *
              (oneMinusT * (control2Y - 2 * control1Y + startY) +
                t * (lastY - 2 * control2Y + control1Y)),
            denominator =
              firstDerivativeX * firstDerivativeX +
              firstDerivativeY * firstDerivativeY +
              errorX * secondDerivativeX +
              errorY * secondDerivativeY,
            nextT =
              Math.abs(denominator) > 1e-9
                ? t - (errorX * firstDerivativeX + errorY * firstDerivativeY) / denominator
                : t;
          (nextT <= parameters[pointIndex - first - 1] || nextT >= 1) &&
            (canReparameterize = false);
          parameters[pointIndex - first] = nextT;
        }
        if (maxError < squaredTolerance) {
          emitSegment(control1X, control1Y, control2X, control2Y, lastX, lastY);
          return;
        }
        splitIndex = worstIndex;
        if (maxError >= previousError || !canReparameterize) break;
        previousError = maxError;
      }
      let [toFirstX, toFirstY] = tangentBetween(splitIndex, first),
        [toLastX, toLastY] = tangentBetween(splitIndex, last),
        [centerTangentX, centerTangentY] = normalize(
          toFirstX - toLastX,
          toFirstY - toLastY,
        );
      fitSegment(first, splitIndex, leftTangentX, leftTangentY, centerTangentX, centerTangentY);
      fitSegment(splitIndex, last, -centerTangentX, -centerTangentY, rightTangentX, rightTangentY);
    },
    fitRange = (first: number, last: number): void => {
      let [previousX, previousY] = [xs[first], ys[first]];
      for (let pointIndex = first + 1; pointIndex < last; pointIndex++) {
        let [currentX, currentY] = [xs[pointIndex], ys[pointIndex]];
        distanceBetween(pointIndex, pointIndex + 1) < 4 * tolerance &&
          Math.sqrt((currentX - previousX) ** 2 + (currentY - previousY) ** 2) <
            4 * tolerance &&
          ((xs[pointIndex] = (previousX + 2 * currentX + xs[pointIndex + 1]) / 4),
          (ys[pointIndex] = (previousY + 2 * currentY + ys[pointIndex + 1]) / 4));
        [previousX, previousY] = [currentX, currentY];
      }
      fitSegment(
        first,
        last,
        ...tangentBetween(first, last),
        ...tangentBetween(last, first),
      );
    },
    segmentStart = 0,
    turnCosine = (pointIndex: number): number => {
      if (
        pointIndex <= segmentStart ||
        pointIndex + 1 >= length ||
        distanceBetween(pointIndex, pointIndex - 1) > 16 * tolerance ||
        distanceBetween(pointIndex, pointIndex + 1) > 16 * tolerance
      )
        return 1;
      let [beforeIndex, afterIndex] = [pointIndex - 1, pointIndex + 1];
      for (; beforeIndex > segmentStart && distanceBetween(pointIndex, beforeIndex) < 4 * tolerance; )
        beforeIndex--;
      for (; afterIndex < length - 1 && distanceBetween(pointIndex, afterIndex) < 4 * tolerance; )
        afterIndex++;
      let [incomingX, incomingY] = normalize(
          xs[pointIndex] - xs[beforeIndex],
          ys[pointIndex] - ys[beforeIndex],
        ),
        [outgoingX, outgoingY] = normalize(
          xs[afterIndex] - xs[pointIndex],
          ys[afterIndex] - ys[pointIndex],
        );
      return incomingX * outgoingX + incomingY * outgoingY;
    };
  for (let count = 1; count + 1 < length; count++) {
    let cosine = turnCosine(count);
    cosine < 0.5 &&
      cosine <= turnCosine(count + 1) &&
      (fitRange(segmentStart, count), (segmentStart = count));
  }
  fitRange(segmentStart, length - 1);
  return curveCoords;
}
/**
 * 把三次曲线在各轴极值处拆开，使每一段在 x、y 方向都单调；段长太短的拆分被忽略。
 * 输入输出格式同 fitPenCurve。只有两点的直线原样复制。
 */
export function flattenCubicPath(coords: number[], tolerance = 0.05): number[] {
  let flattened = [coords[0], coords[1]];
  if (coords.length === 4) return [...coords];
  for (let count = 2; count + 5 < coords.length; count += 6) {
    let currentX = flattened[flattened.length - 2],
      currentY = flattened[flattened.length - 1],
      [control1X, control1Y, control2X, control2Y] = [
        coords[count],
        coords[count + 1],
        coords[count + 2],
        coords[count + 3],
      ],
      [endX, endY] = [coords[count + 4], coords[count + 5]],
      splitTimes = [];
    for (let [startCoord, control1Coord, control2Coord, endCoord] of [
      [currentX, control1X, control2X, endX],
      [currentY, control1Y, control2Y, endY],
    ]) {
      if (
        Math.min(control1Coord, control2Coord) >= Math.min(startCoord, endCoord) - tolerance &&
        Math.max(control1Coord, control2Coord) <= Math.max(startCoord, endCoord) + tolerance
      )
        continue;
      let cubicA = -startCoord + 3 * control1Coord - 3 * control2Coord + endCoord,
        cubicB = 2 * (startCoord - 2 * control1Coord + control2Coord),
        cubicC = control1Coord - startCoord,
        roots =
          Math.abs(cubicA) < 1e-9
            ? Math.abs(cubicB) < 1e-9
              ? []
              : [-cubicC / cubicB]
            : ((discriminant: number): number[] =>
                discriminant < 0
                  ? []
                  : [
                      (-cubicB + Math.sqrt(discriminant)) / (2 * cubicA),
                      (-cubicB - Math.sqrt(discriminant)) / (2 * cubicA),
                    ])(cubicB * cubicB - 4 * cubicA * cubicC);
      for (let root of roots)
        root > 0.001 && root < 1 - 0.001 && splitTimes.push(root);
    }
    splitTimes.sort(
      (timeA: number, timeB: number): number => timeA - timeB,
    );
    let consumedTime = 0;
    for (let splitTime of splitTimes) {
      let localTime = (splitTime - consumedTime) / (1 - consumedTime);
      if (localTime <= 0.001 || localTime >= 1 - 0.001) continue;
      let firstMidX = currentX + (control1X - currentX) * localTime,
        firstMidY = currentY + (control1Y - currentY) * localTime,
        secondMidX = control1X + (control2X - control1X) * localTime,
        secondMidY = control1Y + (control2Y - control1Y) * localTime,
        thirdMidX = control2X + (endX - control2X) * localTime,
        thirdMidY = control2Y + (endY - control2Y) * localTime,
        leftMidX = firstMidX + (secondMidX - firstMidX) * localTime,
        leftMidY = firstMidY + (secondMidY - firstMidY) * localTime,
        rightMidX = secondMidX + (thirdMidX - secondMidX) * localTime,
        rightMidY = secondMidY + (thirdMidY - secondMidY) * localTime,
        splitX = leftMidX + (rightMidX - leftMidX) * localTime,
        splitY = leftMidY + (rightMidY - leftMidY) * localTime;
      (splitX - currentX) ** 2 + (splitY - currentY) ** 2 < 0.25 ||
        (splitX - endX) ** 2 + (splitY - endY) ** 2 < 0.25 ||
        (flattened.push(firstMidX, firstMidY, leftMidX, leftMidY, splitX, splitY),
        ([currentX, currentY, control1X, control1Y, control2X, control2Y] = [
          splitX,
          splitY,
          rightMidX,
          rightMidY,
          thirdMidX,
          thirdMidY,
        ]),
        (consumedTime = splitTime));
    }
    flattened.push(control1X, control1Y, control2X, control2Y, endX, endY);
  }
  return flattened;
}
/**
 * 把坐标序列写成 SVG 路径：4 个数是直线 "M x y L x y"，否则是 "M x y C …"。
 * 数字按 decimals 位小数四舍五入并去掉多余的 0。
 */
export function serializePenPath(coords: number[], decimals: number): string {
  let scale = Math.pow(10, decimals),
    formatNumber = (amount: number): string => {
      let text = (Math.round(amount * scale) / scale).toFixed(
        decimals,
      );
      text.indexOf(".") >= 0 && (text = text.replace(/\.?0+$/, ""));
      return text === "-0" ? "0" : text;
    },
    path = "M" + formatNumber(coords[0]) + " " + formatNumber(coords[1]);
  if (coords.length === 4)
    return path + " L" + formatNumber(coords[2]) + " " + formatNumber(coords[3]);
  for (let count = 2; count < coords.length; count++)
    path += ((count - 2) % 6 === 0 ? " C" : " ") + formatNumber(coords[count]);
  return path;
}
/**
 * 笔迹的外框与以外框左上角为原点的路径：返回 { x, y, w, h, d }。
 * 宽高按 decimals 位小数取整；coords 的格式同 fitPenCurve 的输出。
 */
export function penPathBounds(coords: number[], decimals: number): Rectangle & { d: string } {
  let [minX, minY, maxX, maxY] = [
    1 / 0,
    1 / 0,
    -1 / 0,
    -1 / 0,
  ];
  for (let index = 0; index + 1 < coords.length; index += 2)
    [minX, minY, maxX, maxY] = [
      Math.min(minX, coords[index]),
      Math.min(minY, coords[index + 1]),
      Math.max(maxX, coords[index]),
      Math.max(maxY, coords[index + 1]),
    ];
  let scale = 10 ** decimals,
    roundValue = (amount: number): number =>
      Math.round(amount * scale) / scale;
  return {
    x: minX,
    y: minY,
    w: roundValue(maxX - minX),
    h: roundValue(maxY - minY),
    d: serializePenPath(
      coords.map(
        (coord: number, coordIndex: number): number =>
          coord - (coordIndex % 2 === 0 ? minX : minY),
      ),
      decimals,
    ),
  };
}
/**
 * 把笔迹路径（M、L、C 命令）展开成折线点，曲线按 curveSteps 段采样。
 * 第一个点和每个 M 命令的点 move 为 true。无法识别的内容被忽略。
 */
export function parsePenPath(path: string, curveSteps = 12): PenPoint[] {
  let points: PenPoint[] = [];
  for (let command of (path.match(/[MLC][^MLC]*/g) ?? [])) {
    let numbers = (
        command.slice(1).match(/-?\d+(?:\.\d+)?/g) ?? []
      ).map(Number),
      previousPoint = points[points.length - 1];
    if (command[0] === "C" && previousPoint && numbers.length >= 6)
      for (let count = 1; count <= curveSteps; count++) {
        let t = count / curveSteps,
          oneMinusT = 1 - t;
        points.push({
          move: false,
          x:
            oneMinusT * oneMinusT * oneMinusT * previousPoint.x +
            3 * oneMinusT * oneMinusT * t * numbers[0] +
            3 * oneMinusT * t * t * numbers[2] +
            t * t * t * numbers[4],
          y:
            oneMinusT * oneMinusT * oneMinusT * previousPoint.y +
            3 * oneMinusT * oneMinusT * t * numbers[1] +
            3 * oneMinusT * t * t * numbers[3] +
            t * t * t * numbers[5],
        });
      }
    else
      numbers.length >= 2 &&
        points.push({
          move: command[0] === "M" || !previousPoint,
          x: numbers[0],
          y: numbers[1],
        });
  }
  return points;
}
