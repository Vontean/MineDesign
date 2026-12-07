/** Restored application module; prepare first, initialize in original order. */
import type { WebFontVariantEntry } from "./font-catalog";

function parseGoogleFontsRequest(
  items: string,
  fontOptions?: Record<string, WebFontVariantEntry>,
): string[] {
  let text: string = "https://fonts.googleapis.com/css2?";
  if (
    typeof items != "string" ||
    items.length > 1024 ||
    items.slice(0, text.length) !== text
  )
    return [];
  let value: string[] = items.slice(text.length).split("&");
  if (value.some((queryPart: string): boolean => queryPart.slice(0, 5) === "text="))
    return [];
  let requests: string[] = [];
  for (let familyQuery of value) {
    if (familyQuery.slice(0, 7) !== "family=") continue;
    let maxRequests: number = requests.length + 16,
      familySpec: string = familyQuery.slice(7).replace(/%20| /g, "+"),
      axisSeparator: number = familySpec.indexOf(":"),
      familyName: string = axisSeparator < 0 ? familySpec : familySpec.slice(0, axisSeparator);
    if (!/^[A-Za-z0-9][A-Za-z0-9+._-]{0,99}$/.test(familyName)) continue;
    let variants: string[][] = [["0", "400"]];
    if (axisSeparator >= 0) {
      let axisStart: number = familySpec.indexOf("@", axisSeparator),
        axisNames: string[] = familySpec
          .slice(axisSeparator + 1, axisStart < 0 ? axisSeparator : axisStart)
          .split(","),
        italicAxis: number = axisNames.indexOf("ital"),
        weightAxis: number = axisNames.indexOf("wght");
      if (
        axisStart < 0 ||
        axisNames.some(
          (axis: string): boolean => axis !== "ital" && axis !== "wght",
        )
      )
        continue;
      variants = [];
      for (let variantSpec of familySpec.slice(axisStart + 1).split(";")) {
        let axisValues: string[] = variantSpec.split(","),
          variant: string[] = [
            italicAxis < 0 ? "0" : (axisValues[italicAxis] ?? ""),
            weightAxis < 0 ? "400" : (axisValues[weightAxis] ?? ""),
          ];
        if (
          axisValues.length !== axisNames.length ||
          !/^[01]$/.test(variant[0]) ||
          !/^[1-9]\d{0,3}(?:\.\.[1-9]\d{0,3})?$/.test(variant[1])
        ) {
          variants = [];
          break;
        }
        variants.push(variant);
      }
      if (variants.length === 0) continue;
    }
    let variantKeys: string[] = variants.map(
        (variant: string[]): string => variant[0] + "," + variant[1],
      ),
      knownVariant: WebFontVariantEntry | undefined =
        fontOptions !== undefined &&
        Object.prototype.hasOwnProperty.call(
          fontOptions,
          familyName.replace(/\+/g, " ").toLowerCase(),
        )
          ? fontOptions[familyName.replace(/\+/g, " ").toLowerCase()]
          : undefined,
      result: string[];
    if (knownVariant !== undefined) {
      let callback: (italic: string, weight: number) => boolean = (
        italic: string,
        weight: number,
      ): boolean =>
        variants.some(
          (variant: string[]): boolean =>
            variant[0] === italic &&
            weight >= Number(variant[1].split("..")[0]) &&
            weight <= Number(variant[1].split("..").pop()),
        );
      result = [];
      for (let italicValue of (knownVariant.italic ? ["0", "1"] : ["0"])) {
        if (knownVariant.wght === undefined) {
          for (let weight of (knownVariant.statics ?? []))
            callback(italicValue, weight) ||
              result.push(italicValue + "," + String(weight));
          continue;
        }
        let index: number = 0;
        for (
          let weightValue: number = knownVariant.wght[0];
          weightValue <= knownVariant.wght[1] + 100;
          weightValue += 100
        ) {
          let isInRange: boolean =
            weightValue <= knownVariant.wght[1] && !callback(italicValue, weightValue);
          isInRange && index === 0 && (index = weightValue);
          !isInRange &&
            index !== 0 &&
            (result.push(
              italicValue +
                "," +
                String(index) +
                (weightValue - 100 > index ? ".." + String(weightValue - 100) : ""),
            ),
            (index = 0));
        }
      }
    } else {
      let callback: (variant: string[]) => boolean = (variant: string[]): boolean =>
          Number(variant[1].split("..").pop()) >= 600,
        standardVariants: string[][] = variants.filter(
          (variant: string[]): boolean => variant[0] === "0",
        );
      result = standardVariants
        .map((variant: string[]): string => "1," + variant[1])
        .concat(
          standardVariants.some(callback) ? [] : ["0,700"],
          variants.some(callback) ? [] : ["1,700"],
        );
    }
    for (let variantKey of result) {
      let fontRequest: string =
        text + "family=" + familyName + ":ital,wght@" + variantKey + "&display=swap";
      variantKeys.indexOf(variantKey) < 0 &&
        requests.indexOf(fontRequest) < 0 &&
        requests.length < maxRequests &&
        requests.push(fontRequest);
    }
  }
  return requests;
}
export {
  parseGoogleFontsRequest,
};
