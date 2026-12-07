/** Restored application module; prepare first, initialize in original order. */
import type { DocumentComment } from "./database-document-store";

/** 批注的增删操作；与文档存储的待发布操作同形。 */
type CommentOperation =
  | { op: "add"; comment: DocumentComment }
  | { op: "remove"; id: string };

const maxDocumentComments = 200;
const maxCommentTextLength = 4e3;
const maxCommentAttachments = 4;
function truncateUtf16Safely(text: string, maxUnits: number): string {
  if (text.length <= maxUnits) return text;
  let truncated = text.slice(0, maxUnits),
    lastUnit = truncated.charCodeAt(truncated.length - 1);
  return lastUnit >= 55296 && lastUnit <= 56319
    ? truncated.slice(0, -1)
    : truncated;
}
function isValidCommentImage(imageRef: string): boolean {
  return /^\/?_blob\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(imageRef)
    ? true
    : imageRef.length <= 2e5 &&
        /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(
          imageRef,
        );
}
function getObjectProperty(candidate: unknown, property: string): unknown {
  // 上一行的 typeof 与非 null 判断已保证这里是可按字符串取值的对象。
  return typeof candidate == "object" && candidate !== null
    ? (candidate as Record<string, unknown>)[property]
    : undefined;
}
function parseDocumentComments(rawComments?: unknown): DocumentComment[] {
  if (!Array.isArray(rawComments)) return [];
  let comments: DocumentComment[] = [],
    seenCommentIds = new Set<string>();
  for (let rawComment of rawComments as unknown[]) {
    let commentId = getObjectProperty(rawComment, "id"),
      commentText = getObjectProperty(rawComment, "text"),
      timestamp = getObjectProperty(rawComment, "at");
    if (
      typeof commentId != "string" ||
      commentId.length === 0 ||
      commentId.length > 64 ||
      seenCommentIds.has(commentId) ||
      typeof commentText != "string" ||
      typeof timestamp != "number" ||
      !Number.isFinite(timestamp)
    )
      continue;
    seenCommentIds.add(commentId);
    let author = getObjectProperty(rawComment, "author"),
      userId = getObjectProperty(rawComment, "userId"),
      elementKey = getObjectProperty(rawComment, "elementKey"),
      elementLabel = getObjectProperty(rawComment, "elementLabel"),
      rawImages = getObjectProperty(rawComment, "images"),
      images: string[] = Array.isArray(rawImages)
        ? rawImages
            .filter(
              (imageRef: unknown): imageRef is string =>
                typeof imageRef == "string" && isValidCommentImage(imageRef),
            )
            .slice(0, maxCommentAttachments)
        : [];
    comments.push({
      id: commentId,
      text: truncateUtf16Safely(commentText, maxCommentTextLength),
      at: timestamp,
      author:
        typeof author == "string" && author.length > 0
          ? truncateUtf16Safely(author, 80)
          : "viewer",
      userId:
        typeof userId == "string" && userId.length > 0
          ? truncateUtf16Safely(userId, 128)
          : undefined,
      elementKey:
        typeof elementKey == "string" && elementKey.length > 0
          ? truncateUtf16Safely(elementKey, 400)
          : undefined,
      elementLabel:
        typeof elementLabel == "string"
          ? truncateUtf16Safely(elementLabel, 160)
          : undefined,
      ...(images.length > 0
        ? {
            images: images,
          }
        : {}),
    });
  }
  comments.sort(
    (earlierComment: DocumentComment, laterComment: DocumentComment) =>
      earlierComment.at - laterComment.at,
  );
  return comments.slice(-maxDocumentComments);
}
function applyCommentOperations(
  existingComments: DocumentComment[],
  operations: CommentOperation[],
): DocumentComment[] {
  let comments = existingComments;
  for (let operation of operations)
    if (operation.op === "add") {
      if (
        comments.some(
          (comment: DocumentComment) => comment.id === operation.comment.id,
        ) ||
        comments.length >= maxDocumentComments
      )
        continue;
      comments = [...comments, operation.comment].sort(
        (earlierComment: DocumentComment, laterComment: DocumentComment) =>
          earlierComment.at - laterComment.at,
      );
    } else
      comments = comments.filter(
        (comment: DocumentComment) => comment.id !== operation.id,
      );
  return comments;
}
function filterEffectiveCommentOperations(
  comments: DocumentComment[],
  operations: CommentOperation[],
): CommentOperation[] {
  let commentIds = new Set(
    comments.map((comment: DocumentComment): string => comment.id),
  );
  return operations.filter(
    (operation: CommentOperation) =>
      operation.op === "add"
        ? !commentIds.has(operation.comment.id)
        : commentIds.has(operation.id),
  );
}
function parseCommentOperations(rawOperations?: unknown): CommentOperation[] {
  if (!Array.isArray(rawOperations)) return [];
  let operations: CommentOperation[] = [];
  for (let rawOperation of rawOperations as unknown[]) {
    let operationKind = getObjectProperty(rawOperation, "op");
    if (operationKind === "add") {
      let comment = parseDocumentComments([
        getObjectProperty(rawOperation, "comment"),
      ])[0];
      comment &&
        operations.push({
          op: "add",
          comment: comment,
        });
    } else if (operationKind === "remove") {
      let commentId = getObjectProperty(rawOperation, "id");
      typeof commentId == "string" &&
        commentId.length > 0 &&
        commentId.length <= 64 &&
        operations.push({
          op: "remove",
          id: commentId,
        });
    }
  }
  return operations;
}
export {
  applyCommentOperations,
  filterEffectiveCommentOperations,
  getObjectProperty,
  isValidCommentImage,
  maxCommentAttachments,
  maxCommentTextLength,
  maxDocumentComments,
  parseCommentOperations,
  parseDocumentComments,
  truncateUtf16Safely,
};
