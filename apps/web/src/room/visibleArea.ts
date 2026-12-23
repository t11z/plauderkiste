import { type RefObject, useLayoutEffect } from 'react';

/**
 * Keeps the room inside the part of the window that can be seen. When a phone or a tablet brings up
 * its on-screen keyboard, the browser does not make the page smaller: it lays the keyboard over it
 * and moves the page until the box to write in shows. The characters would then talk outside the
 * picture. The visual viewport says what is left, and the stylesheet gives the room that size.
 */
export function useVisibleArea(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => {
      const view = ref.current;
      // Somebody who zooms in with two fingers wants to see a part of the room, not a smaller room.
      if (!view || viewport.scale > 1.01) return;
      const covered = Math.max(window.innerHeight, document.documentElement.clientHeight) - viewport.height;
      // Bars of the browser that come and go are the business of the stylesheet (dvh). A keyboard is higher.
      if (covered < 120) {
        view.style.removeProperty('--visible-height');
        view.style.removeProperty('--visible-top');
        delete view.dataset.keyboard;
        return;
      }
      view.style.setProperty('--visible-height', `${Math.round(viewport.height)}px`);
      view.style.setProperty('--visible-top', `${Math.round(viewport.pageTop)}px`);
      view.dataset.keyboard = '';
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [ref]);
}
