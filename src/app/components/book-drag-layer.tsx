'use client';

import { useEffect } from 'react';

import { GripVertical } from 'lucide-react';
import { useDragLayer } from 'react-dnd';

import { Book } from '@/lib/types';

import BookCover from './book-cover';
import SeriesMark from './series-mark';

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
        <div className="animate-lift bg-white rounded-2xl flex items-center p-4 shadow-2xl ring-2 ring-accent">
          <div className="mr-3 p-3 md:p-0 rounded-xl bg-blush/40">
            <GripVertical className="w-5 h-5 text-primary" />
          </div>
          <div className="w-12 h-16 rounded-lg mr-3 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-sm bg-primary">
            <BookCover cover={book.cover} width={48} height={64} iconSize={6} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-gray-900 truncate">{book.title}</span>
              {book.in_series && <SeriesMark />}
            </div>
            <div className="text-sm text-gray-500 truncate">{book.author}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookDragLayer;
