import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import type { FeedbackItem } from '@minedesign/contracts/editor-messages';
import { uiMessage } from '@minedesign/contracts/ui-messages';
import { getCachedHostCapability } from '../platform/host-capabilities';
import { useUiLocale } from '../ui-locale';

const previewDelay = 1000;
const previewWidth = 260;
const previewMaxHeight = 156;
const previewInset = 4;
const markerRadius = 12;
const empty = { items: [] as FeedbackItem[] };
const readEmpty = () => empty;
const subscribeEmpty = () => () => {};

interface MarkerPoint {
  id: string;
  x: number;
  y: number;
}

interface MarkerBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function CommentMarkers({ targets, bounds, previewEnabled, onEdit }: {
  targets: readonly MarkerPoint[];
  bounds: MarkerBounds;
  previewEnabled: boolean;
  onEdit(id: string): void;
}) {
  useUiLocale();
  const feedback = getCachedHostCapability('feedback');
  const { items } = useSyncExternalStore<{ items: readonly FeedbackItem[] }>(
    feedback?.subscribe ?? subscribeEmpty,
    feedback?.read ?? readEmpty,
    feedback?.read ?? readEmpty,
  );
  const itemsById = new Map(items.map(item => [item.id, item]));
  return targets.map(target => {
    const item = itemsById.get(target.id);
    if (!item) return null;
    return <CommentMarker key={item.id} item={item} target={target} bounds={bounds}
      previewEnabled={previewEnabled} onEdit={() => onEdit(item.id)} />;
  });
}

function CommentMarker({ item, target, bounds, previewEnabled, onEdit }: {
  item: FeedbackItem;
  target: MarkerPoint;
  bounds: MarkerBounds;
  previewEnabled: boolean;
  onEdit(): void;
}) {
  const tooltipId = useId();
  const [expanded, setExpanded] = useState(false);
  const [fade, setFade] = useState({ top: false, bottom: false });
  const textRef = useRef<HTMLParagraphElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const syncFade = () => {
    const element = textRef.current;
    if (!element) return;
    const top = element.scrollTop > 1;
    const bottom = element.scrollTop + element.clientHeight < element.scrollHeight - 1;
    setFade(current => (current.top === top && current.bottom === bottom ? current : { top, bottom }));
  };
  const close = () => {
    clearTimeout(timer.current);
    setExpanded(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!previewEnabled) close();
  }, [previewEnabled]);

  const show = previewEnabled && expanded;
  useEffect(() => {
    if (!show) {
      setFade(current => (current.top || current.bottom ? { top: false, bottom: false } : current));
      return;
    }
    syncFade();
    const frame = requestAnimationFrame(syncFade);
    return () => cancelAnimationFrame(frame);
  }, [show, item.text]);
  const right = bounds.right - target.x;
  const left = target.x - bounds.left;
  const bottom = bounds.bottom - target.y;
  const top = target.y - bounds.top;
  const growLeft = right < previewWidth - markerRadius - previewInset && left > right;
  const growUp = bottom < previewMaxHeight + 24 && top > bottom;
  const insetX = Math.min(previewInset, Math.max(0, (growLeft ? right : left) - markerRadius));
  const insetY = Math.min(previewInset, Math.max(0, (growUp ? bottom : top) - markerRadius));
  const edit = () => {
    close();
    onEdit();
  };

  return (
    <div className="mdn-comment-marker" data-mdn-comment-marker="" data-expanded={show || undefined}
      data-grow-left={growLeft || undefined} data-grow-up={growUp || undefined}
      style={{
        left: target.x,
        top: target.y,
        '--preview-inset-x': `${insetX}px`,
        '--preview-inset-y': `${insetY}px`,
        '--preview-width': `${Math.min(previewWidth, Math.max(88, (growLeft ? left : right) + markerRadius + insetX))}px`,
        '--preview-text-height': `${Math.min(previewMaxHeight, Math.max(36, (growUp ? top : bottom) - 24))}px`,
      } as CSSProperties}
      onPointerEnter={event => {
        if (!previewEnabled || event.pointerType === 'touch') return;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setExpanded(true), previewDelay);
      }}
      onPointerLeave={close}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onPointerDown={event => event.stopPropagation()}
      onWheel={event => {
        if (show && event.target instanceof Element && event.target.closest('.mdn-comment-preview')) event.stopPropagation();
      }}
    >
      <div id={tooltipId} role="tooltip" aria-hidden={!show} className="mdn-comment-preview"
        data-testid={show ? 'mdn-comment-preview' : undefined}
        onTransitionEnd={syncFade}>
        <div className="mdn-comment-preview-body">
          <div className="mdn-comment-preview-content">
            <p ref={textRef} tabIndex={show ? 0 : undefined}
              data-fade-top={fade.top || undefined} data-fade-bottom={fade.bottom || undefined}
              onScroll={syncFade}>{item.text}</p>
            {item.status === 'sent' && <span className="mdn-comment-preview-state">{uiMessage('feedback.comments.sent')}</span>}
          </div>
        </div>
      </div>
      <button type="button" className="mdn-comment-marker-number" data-testid="mdn-comment-marker"
        data-id={item.id} aria-label={uiMessage('feedback.comments.card', { n: item.n })}
        aria-describedby={show ? tooltipId : undefined}
        onDoubleClick={edit}
        onClick={event => { if (event.detail === 0) edit(); }}
        onFocus={event => {
          if (previewEnabled && event.currentTarget.matches(':focus-visible')) setExpanded(true);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape' && show) {
            event.stopPropagation();
            close();
          }
        }}
      >{item.n}</button>
    </div>
  );
}
