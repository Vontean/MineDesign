/**
 * 设计系统编辑器字体快照独有的图标码位。
 * 设计稿编辑器的字体快照没有这些字形；启动时由设计系统注册，cds 默认表保持不变。
 */
export const designSystemIconFontMetadata = {
  icons: {
    Comment: 57729,
    CommentFilled: 57730,
    FolderLink: 57732,
    ArrowBendUpLeft: 57733,
    Circle: 57734,
    Github: 57735,
    Images: 57736,
    SpeakerSlash: 57737,
    CirclesAdd: 57738,
  },
  secondary: {
    JustifyCenter: 57731,
  },
} as const;
