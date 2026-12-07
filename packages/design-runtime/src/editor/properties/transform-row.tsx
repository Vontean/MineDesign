import { useUiLocale } from '../../ui-locale.ts';
import { parseCssTransform, serializeCssTransform } from "../css/transforms";
import { getFineUnitStep, roundCssNumber } from "../css/values";
import { PropertyCssTextRow } from "./css-value-row";
import { useStyleCommitScrub } from "./live-scrub";
import { NumericInput } from "./numeric-input";
import { PropertyRow, type PropertyRowProps } from "./row";
import type { InheritedField } from "./inherited-field";

interface TransformValue {
  x: { value: number; unit?: string };
  y: { value: number; unit?: string };
  rotate: { value: number; unit?: string };
  scaleX: number;
  scaleY: number;
  [key: string]: unknown;
}

interface TransformAxis {
  value: number;
  unit: string;
}

interface TransformAxisRowProps {
  label: string;
  name: string;
  value: number;
  unit: string;
  step: number;
  mixed?: boolean;
  disabled?: boolean;
  onChange(nextValue: TransformAxis): void;
}

const PropertiesTransformRowRowColumnRowReverseConfig: Record<string, string> = {
  row: "ArrowRight",
  column: "ArrowDown",
  "row-reverse": "ArrowLeft",
  "column-reverse": "ArrowUp",
};

function TransformAxisRow({
  label: label,
  name: name,
  value: currentValue,
  unit: unit,
  step: step,
  mixed: mixed,
  disabled: isDisabled,
  onChange: onChange,
}: TransformAxisRowProps) {
  useUiLocale();
  let displayStep =
      getFineUnitStep(unit, undefined) != null ? 0.1 : step,
    commitScrub = useStyleCommitScrub(
      (newValue: number): void =>
        onChange({
          value: newValue,
          unit: unit,
        }),
    );
  return (
    <div className={"min-w-[4.25rem] flex-1 basis-[4.25rem]"}>
      <NumericInput
        value={mixed ? undefined : roundCssNumber(currentValue, unit)}
        mixed={mixed}
        prefix={label}
        unit={unit && unit !== "px" && unit !== "deg" ? unit : undefined}
        refuseLetters={true}
        ownUnit={unit}
        step={displayStep}
        smallStep={displayStep === 0.1 ? 0.01 : undefined}
        emptyStepFrom={mixed ? null : undefined}
        steppers={false}
        aria-label={name}
        disabled={isDisabled}
        onValue={(enteredValue?: number): void => {
          enteredValue === undefined ||
            (!mixed && enteredValue === currentValue) ||
            onChange({
              value: enteredValue,
              unit: unit,
            });
        }}
        onScrub={mixed ? undefined : commitScrub.onScrub}
        onScrubEnd={commitScrub.onScrubEnd}
      />
    </div>
  );
}
export interface TransformRowState extends InheritedField {
  prop: string;
}

interface PropertyTransformRowProps {
  state: TransformRowState;
  onCommit(prop: string, value: unknown): void;
  shell: Omit<PropertyRowProps, "label">;
}

function PropertyTransformRow({
  state: propertyState,
  onCommit: onCommit,
  shell: shell,
}: PropertyTransformRowProps) {
  useUiLocale();
  let transformText = propertyState.mixed ? "" : (propertyState.value ?? ""),
    parsedTransform = parseCssTransform(transformText) as TransformValue | null;
  if (!parsedTransform)
    return (
      <PropertyCssTextRow
        state={propertyState}
        onCommit={onCommit}
        shell={shell}
      />
    );
  let commitTransform = (nextTransform: TransformValue): void => {
    let serializedTransform = serializeCssTransform(nextTransform);
    (!propertyState.mixed && serializedTransform === transformText) ||
      onCommit(propertyState.prop, serializedTransform || (propertyState.inheritedFrom ? "none" : null));
  };
  return (
    <PropertyRow {...shell} className={"items-start"}>
      <div className={"flex min-w-0 flex-1 flex-wrap gap-2"}>
        <TransformAxisRow
          label={"X"}
          name={"Move X"}
          value={parsedTransform.x.value}
          unit={parsedTransform.x.unit || "px"}
          step={1}
          mixed={propertyState.mixed}
          disabled={propertyState.disabled}
          onChange={(nextX: TransformAxis): void =>
            commitTransform({
              ...parsedTransform,
              x: nextX,
            })
          }
        />
        <TransformAxisRow
          label={"Y"}
          name={"Move Y"}
          value={parsedTransform.y.value}
          unit={parsedTransform.y.unit || "px"}
          step={1}
          mixed={propertyState.mixed}
          disabled={propertyState.disabled}
          onChange={(nextY: TransformAxis): void =>
            commitTransform({
              ...parsedTransform,
              y: nextY,
            })
          }
        />
        <TransformAxisRow
          label={"\u2220"}
          name={"Rotate"}
          value={parsedTransform.rotate.value}
          unit={parsedTransform.rotate.unit || "deg"}
          step={1}
          mixed={propertyState.mixed}
          disabled={propertyState.disabled}
          onChange={(nextRotate: TransformAxis): void =>
            commitTransform({
              ...parsedTransform,
              rotate: nextRotate,
            })
          }
        />
        <TransformAxisRow
          label={"\u2922x"}
          name={"Scale X"}
          value={parsedTransform.scaleX}
          unit={""}
          step={0.01}
          mixed={propertyState.mixed}
          disabled={propertyState.disabled}
          onChange={(nextScaleX: TransformAxis): void =>
            commitTransform({
              ...parsedTransform,
              scaleX: nextScaleX.value,
            })
          }
        />
        <TransformAxisRow
          label={"\u2922y"}
          name={"Scale Y"}
          value={parsedTransform.scaleY}
          unit={""}
          step={0.01}
          mixed={propertyState.mixed}
          disabled={propertyState.disabled}
          onChange={(nextScaleY: TransformAxis): void =>
            commitTransform({
              ...parsedTransform,
              scaleY: nextScaleY.value,
            })
          }
        />
      </div>
    </PropertyRow>
  );
}
export {
  PropertiesTransformRowRowColumnRowReverseConfig,
  PropertyTransformRow,
  TransformAxisRow,
};
