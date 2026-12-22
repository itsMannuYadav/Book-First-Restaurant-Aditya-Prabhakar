/**
 * Sends a small copy of the dish from the tapped button into the basket, so
 * the guest sees where it went. Purely decorative and removed when done.
 */
export function flyToBasket(from: DOMRect, dish: { imageUrl?: string; icon?: string }): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "fixed",
    left: `${from.left + from.width / 2 - 24}px`,
    top: `${from.top + from.height / 2 - 24}px`,
    width: "48px",
    height: "48px",
    borderRadius: "999px",
    display: "grid",
    placeItems: "center",
    fontSize: "26px",
    background: dish.imageUrl ? "#fff center / cover" : "#fff",
    boxShadow: "0 10px 24px rgba(0,0,0,.35)",
    zIndex: "70",
    pointerEvents: "none",
  });
  if (dish.imageUrl) el.style.backgroundImage = `url(${JSON.stringify(dish.imageUrl)})`;
  else el.textContent = dish.icon || "🍽️";
  document.body.append(el);

  // The bar slides in from below, so aim for where it rests.
  const dx = window.innerWidth / 2 - (from.left + from.width / 2);
  const dy = window.innerHeight - 50 - (from.top + from.height / 2);
  el.animate(
    [
      { transform: "translate(0,0) scale(.5)", opacity: 0.4 },
      { transform: `translate(${dx * 0.15}px, -46px) scale(1.15)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${dx}px, ${dy}px) scale(.35) rotate(200deg)`, opacity: 0.9 },
    ],
    { duration: 620, easing: "cubic-bezier(.45,.05,.55,.95)" },
  ).onfinish = () => el.remove();
}
