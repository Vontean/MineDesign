import { uiMessage } from '@minedesign/contracts/ui-messages';
import type { SectionRow, AssetRevealTarget, EditorExtraScale } from "../../contracts/application";
import { extraTokenFamilySectionId } from "../../editor/view-model";
import { initialSectionFromHash } from "./navigation";

const CORE_DESIGN_SYSTEM_SECTIONS: SectionRow[] = [
  {
    id: "readme",
    get label() { return uiMessage("design-system.designSystemApp.overview"); },
  },
  {
    id: "colors",
    get label() { return uiMessage("design-system.designSystemApp.colors"); },
  },
  {
    id: "type",
    get label() { return uiMessage("design-system.designSystemApp.typography"); },
  },
  {
    id: "spacing",
    get label() { return uiMessage("design-system.designSystemApp.spacing"); },
  },
  {
    id: "corners",
    get label() { return uiMessage("design-system.designSystemApp.cornerRadius"); },
  },
  {
    id: "shadows",
    get label() { return uiMessage("design-system.designSystemApp.shadows"); },
  },
];
const CONTENT_DESIGN_SYSTEM_SECTIONS: SectionRow[] = [
  {
    id: "components",
    get label() { return uiMessage("design-system.designSystemApp.components"); },
  },
  {
    id: "assets",
    get label() { return uiMessage("design-system.designSystemApp.assets"); },
  },
];
const BUILTIN_DESIGN_SYSTEM_SECTION_IDS: string[] = [
  ...CORE_DESIGN_SYSTEM_SECTIONS,
  ...CONTENT_DESIGN_SYSTEM_SECTIONS,
].map((sectionId) => sectionId.id);
/** 是否为 token 族章节（`family-<key>`）；前缀本身不算。 */
function isExtraTokenSection(section: string): boolean {
  return section.startsWith("family-") && section.length > 7;
}
/** 页面锚点或搜索结果里的章节 id 是否属于本页（固定章节或 token 族章节）。 */
function isDesignSystemSection(sectionId: string): boolean {
  return BUILTIN_DESIGN_SYSTEM_SECTION_IDS.includes(sectionId) || isExtraTokenSection(sectionId);
}
/** 打开页面时的起始章节：取地址里的锚点，不认识就回到概览。 */
function initialDesignSystemSection(): string {
  return initialSectionFromHash(isDesignSystemSection, "readme");
}
const PENDING_DESIGN_SYSTEM_SECTIONS: SectionRow[] = [
  ...CORE_DESIGN_SYSTEM_SECTIONS,
  ...CONTENT_DESIGN_SYSTEM_SECTIONS,
].filter((section) => section.id !== "readme");
/**
 * 左侧导航的章节行：固定的颜色等章节、本作品里出现的 token 族章节，再接内容章节（组件、素材）。
 * 章节 id 与页面锚点一致，token 族章节为 `family-<key>`。
 */
function designSystemSections(extraGroups: EditorExtraScale[]): SectionRow[] {
  return [
  ...CORE_DESIGN_SYSTEM_SECTIONS,
  ...extraGroups.map((extraGroup) => ({
    id: extraTokenFamilySectionId(extraGroup.key),
    label: extraGroup.title,
  })),
  ...CONTENT_DESIGN_SYSTEM_SECTIONS,
  ];
}
const REVEAL_SECTION_BY_KIND: Record<AssetRevealTarget["kind"], string> = {
  type: "type",
  assets: "assets",
  guidance: "readme",
};
export {
  BUILTIN_DESIGN_SYSTEM_SECTION_IDS,
  CONTENT_DESIGN_SYSTEM_SECTIONS,
  CORE_DESIGN_SYSTEM_SECTIONS,
  designSystemSections,
  initialDesignSystemSection,
  isDesignSystemSection,
  isExtraTokenSection,
  PENDING_DESIGN_SYSTEM_SECTIONS,
  REVEAL_SECTION_BY_KIND,
};
