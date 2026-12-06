import { uiMessage } from '@minedesign/contracts/ui-messages';
import { useUiLocale } from '../../ui-locale.ts';
import type * as React from "react";
import { ComponentsCollapsibleRootTriggerPanelConfig } from "@minedesign/cds/components/collapsible";
import { joinClassNames } from "../chrome/overlay-state";
import { reactForPropertyRow } from "../inspector/context-part-2";
import { EditorIcon, isNestedPropertyControl, propertyGutterClassName, secondaryIconButtonClassName, PropertyActions, type PropertyActionItem } from "./primitives";
import * as jsxForPropertySection from "react/jsx-runtime";

let sectionControlWarningShown = false;
let sectionTitleWarningShown = false;

interface PropertySectionHeaderProps {
  title?: React.ReactNode;
  actions?: React.ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  subsection?: boolean;
  className?: string;
}

function PropertySectionHeader({
  title: title,
  actions: actions,
  collapsed: collapsed,
  onToggle: onToggle,
  subsection: subsection,
  className: className,
}: PropertySectionHeaderProps) {
  useUiLocale();
  let isToggleable = onToggle !== undefined,
    headerClassName = joinClassNames(
      "flex min-w-0 shrink-0 items-center gap-xs select-none",
      propertyGutterClassName,
      subsection
        ? "pt-2 pb-1 text-footnote font-semibold text-secondary"
        : "min-h-10 border-t border-alpha-2 py-2 text-body-semibold text-primary first:border-t-0",
      className,
    ),
    expandIcon = isToggleable ? (
      <span
        aria-hidden={"true"}
        className={
          "-my-1 flex size-control shrink-0 items-center justify-center"
        }
      >
        <EditorIcon
          name={"CaretRight"}
          size={16}
          className={joinClassNames(
            "text-secondary transition-transform duration-fast",
            !collapsed && "rotate-90",
          )}
        />
      </span>
    ) : null;
  return isToggleable && !actions ? (
    <h3 className={"contents"}>
      <button
        type={"button"}
        aria-expanded={!collapsed}
        onClick={onToggle}
        className={joinClassNames(
          headerClassName,
          "w-full cursor-default text-left outline-none focus-visible:outline-hidden focus-visible:shadow-focus",
        )}
      >
        <span className={"min-w-0 flex-1 truncate"}>{title}</span>
        {expandIcon}
      </button>
    </h3>
  ) : (
    <div
      onClick={
        isToggleable
          ? (event) => {
              isNestedPropertyControl(
                event.currentTarget,
                event.target as Element,
              ) || onToggle!();
            }
          : undefined
      }
      className={joinClassNames(
        headerClassName,
        isToggleable && "cursor-default",
      )}
    >
      <h3 className={"contents"}>
        {isToggleable ? (<button
            type={"button"}
            aria-expanded={!collapsed}
            onClick={(event) => {
              event.stopPropagation();
              onToggle!();
            }}
            className={
              "-my-1 min-w-0 flex-1 cursor-default truncate rounded-sm py-1 text-left text-inherit outline-none focus-visible:outline-hidden focus-visible:shadow-focus"
            }
          >
            {title}
          </button>) : (<span className={"min-w-0 flex-1 truncate"}>{title}</span>)}
      </h3>
      {actions ? (<span
          className={joinClassNames(
            "-my-1 flex shrink-0 items-center gap-0.5",
            secondaryIconButtonClassName,
          )}
          onClick={
            isToggleable
              ? (event) => event.stopPropagation()
              : undefined
          }
        >
          {actions}
        </span>) : (null)}
      {expandIcon}
    </div>
  );
}
function warnConflictingSectionControl() {
  sectionControlWarningShown ||
    ((sectionControlWarningShown = true),
    console.error(
      "PropertySection: pass either collapsed/onToggle (controlled) or collapsible/defaultOpen (uncontrolled), not both \u2014 collapsed wins.",
    ));
}
function warnMissingSectionTitle() {
  sectionTitleWarningShown ||
    ((sectionTitleWarningShown = true),
    console.error(
      "PropertySection: collapsible needs a title (the header is the toggle) \u2014 ignored on a title-less section.",
    ));
}
export interface PropertySectionProps {
  title?: React.ReactNode;
  addItems?: PropertyActionItem[];
  addLabel?: string;
  defaultAddOpen?: boolean;
  actions?: React.ReactNode | false;
  action?: React.ReactNode | false;
  collapsed?: boolean;
  onToggle?: () => void;
  collapsible?: boolean;
  defaultOpen?: boolean;
  subsection?: boolean;
  iconColumn?: boolean;
  children?: React.ReactNode;
  className?: string;
  "data-testid"?: string;
}

function PropertySection({
  title: title,
  addItems: addItems,
  addLabel: addLabel,
  defaultAddOpen: defaultAddOpen,
  actions: actions,
  action: action,
  collapsed: collapsed,
  onToggle: onToggle,
  collapsible = false,
  defaultOpen = false,
  subsection: subsection,
  iconColumn = false,
  children: children,
  className: className,
  "data-testid": dataTestid,
}: PropertySectionProps) {
  useUiLocale();
  let hasChildren =
      reactForPropertyRow.Children.toArray(children).length > 0,
    [isOpen, setIsOpen] = (0, reactForPropertyRow.useState)(
      defaultOpen,
    ),
    isControlled = collapsed !== undefined;
  isControlled && collapsible && warnConflictingSectionControl();
  collapsible && title === undefined && warnMissingSectionTitle();
  let isSelfControlled = !isControlled && !!collapsible && title !== undefined,
    isCollapsed = isControlled ? collapsed : isSelfControlled ? !isOpen : undefined,
    handleToggle = isSelfControlled
      ? () => {
          setIsOpen((wasOpen: boolean) => !wasOpen);
          onToggle?.();
        }
      : onToggle,
    isExpanded = isCollapsed !== true,
    sectionName = typeof title == "string" ? title : undefined,
    headerActions = actions ?? action,
    hasHeaderActions = headerActions != null && headerActions !== false,
    addMenu =
      addItems !== undefined && addItems.length > 0 ? (
        <PropertyActions
          section={sectionName}
          aria-label={addLabel}
          items={addItems}
          defaultOpen={defaultAddOpen}
        />
      ) : null,
    headerTrailing =
      addMenu !== null || hasHeaderActions ? (
        <jsxForPropertySection.Fragment>
          {addMenu}
          {hasHeaderActions ? (headerActions) : (null)}
        </jsxForPropertySection.Fragment>
      ) : undefined,
    sectionClassName = joinClassNames(
      "flex min-w-0 shrink-0 flex-col",
      !subsection && "border-alpha-2 [&:not(:first-child)]:border-t",
      title === undefined && !subsection && "[&:not(:first-child)]:pt-2",
      iconColumn && "[--pp-iconcol:var(--cds-h-control)]",
      className,
    ),
    header =
      title !== undefined ? (
        <PropertySectionHeader
          title={title}
          actions={headerTrailing}
          collapsed={isCollapsed}
          onToggle={handleToggle}
          subsection={subsection}
        />
      ) : null,
    body = (
      <div data-pp-section-body={""} className={"flex min-w-0 flex-col pb-2"}>
        {children}
      </div>
    );
  return isCollapsed !== undefined ? (
    <ComponentsCollapsibleRootTriggerPanelConfig.Root
      open={isExpanded}
      data-testid={dataTestid}
      className={sectionClassName}
    >
      {header}
      {hasChildren ? (<ComponentsCollapsibleRootTriggerPanelConfig.Panel>
          {body}
        </ComponentsCollapsibleRootTriggerPanelConfig.Panel>) : (null)}
    </ComponentsCollapsibleRootTriggerPanelConfig.Root>
  ) : (
    <div data-testid={dataTestid} className={sectionClassName}>
      {header}
      {hasChildren ? (body) : (null)}
    </div>
  );
}
export {
  PropertySection,
  PropertySectionHeader,
  sectionControlWarningShown,
  sectionTitleWarningShown,
  warnConflictingSectionControl,
  warnMissingSectionTitle,
};
