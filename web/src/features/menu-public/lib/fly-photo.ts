/** Where a dish's photo sits on the menu page, if it is on screen right now. */
export function cardPhotoRect(itemId: string): DOMRect | null {
  const box = document
    .getElementById(`dish-${itemId}`)
    ?.querySelector("[data-dish-photo]")
    ?.getBoundingClientRect();
  if (!box || box.bottom < 60 || box.top > window.innerHeight - 40) return null;
  return box;
}

/**
 * Moves a copy of the photo from one place to another, so the big photo is
 * seen to be the small one. Returns a function that stops it early.
 */
export function flyPhoto(src: string, from: DOMRect, to: DOMRect, onDone?: () => void): () => void {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "";
  Object.assign(img.style, {
    position: "fixed",
    objectFit: "cover",
    zIndex: "75",
    pointerEvents: "none",
    boxShadow: "0 24px 60px rgba(0,0,0,.45)",
  });
  document.body.append(img);
  const place = (r: DOMRect, radius: number) => ({
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    borderRadius: `${radius}px`,
  });
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    img.remove();
    onDone?.();
  };
  img.animate([place(from, 12), place(to, from.width < to.width ? 20 : 12)], {
    duration: 300,
    easing: "cubic-bezier(.3,.9,.3,1)",
    fill: "both",
  }).onfinish = stop;
  return stop;
}
