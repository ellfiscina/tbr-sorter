'use client';

import { useEffect } from 'react';

import { GripVertical } from 'lucide-react';
import { useDragLayer } from 'react-dnd';

import { Book } from '@/lib/types';

import StackedCover from './stacked-cover';

export interface BookDragItem {
  id: string;
  index: number;
  book: Book;
  // Where the row was when the drag started, so the lifted copy starts exactly
  // on top of it.
  rect: { left: number; top: number; width: number; height: number };
}

// How close to the top or bottom of the screen (px) the pointer must be to
// scroll the page, and the fastest scroll per frame (px).
const EDGE = 90;
const MAX_SPEED = 14;

/**
 * Draws the book being dragged as a "lifted" card that follows the pointer.
 * The touch backend used on phones draws nothing by itself, and on desktop
 * this replaces the browser's faint ghost image. Also scrolls the page when
 * the pointer is near the top or bottom edge, so a book can be dragged
 * further than the visible part of the list.
 */
const BookDragLayer = () => {
  const { item, isDragging, offset, pointer } = useDragLayer((monitor) => ({
    item: monitor.getItem() as BookDragItem | null,
    isDragging: monitor.isDragging() && monitor.getItemType() === 'book',
    offset: monitor.getDifferenceFromInitialOffset(),
    pointer: monitor.getClientOffset(),
  }));

  const pointerY = pointer?.y ?? null;

  useEffect(() => {
    if (!isDragging || pointerY === null) return;

    let speed = 0;
    if (pointerY < EDGE) speed = -MAX_SPEED * (1 - pointerY / EDGE);
    else if (pointerY > window.innerHeight - EDGE) {
      speed = MAX_SPEED * (1 - (window.innerHeight - pointerY) / EDGE);
    }
    if (speed === 0) return;

    let frame = requestAnimationFrame(function step() {
      window.scrollBy(0, speed);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isDragging, pointerY]);

  if (!isDragging || !item?.rect || !offset) return null;

  const { book, rect } = item;

  return (
    <div className="pointer-events-none fixed inset-0 z-40" aria-hidden="true">
      <div
        className="absolute"
        style={{
          left: rect.left,
          top: rect.top,
          width: rect.width,
          // Vertical only: the list only reorders up and down.
          transform: `translateY(${offset.y}px)`,
        }}
      >
        <div className="animate-lift bg-white rounded-2xl flex items-center gap-3.5 py-3 pl-4 pr-1 shadow-2xl ring-2 ring-primary">
          <StackedCover cover={book.cover} inSeries={book.in_series} width={44} height={60} iconSize={5} />
          <div className="flex-1 min-w-0">
            <div className="text-gray-900 truncate">{book.title}</div>
            <div className="text-sm text-gray-500 truncate">{book.author}</div>
          </div>
          <div className="p-3 text-primary">
            <GripVertical className="w-5 h-5" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookDragLayer;
