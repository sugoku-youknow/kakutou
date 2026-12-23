// お店のアイテムの絵（48×48）
const S = 'stroke="#3b3029" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"', w = s => `<svg viewBox="0 0 48 48" aria-hidden="true">${s}</svg>`;
export const ICON = {
  ban: w(`<g ${S}><path d="M22 10c1 8-2 15-13 21-3 2-2 6 2 6 9 0 15-7 16-16z" fill="#ffd93b"/><path d="M26 10c-1 8 2 15 13 21 3 2 2 6-2 6-9 0-15-7-16-16z" fill="#ffd93b"/><path d="M21 9c-3 12-2 22 0 30 1 4 5 4 6 0 2-8 3-18 0-30z" fill="#ffe97a"/><path d="M20.500 11V6h7v5z" fill="#8a6a2a"/></g>`),
  dash: w(`<g ${S}><path d="M14 13h20v26a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z" fill="#f0503c"/><path d="M14 13l3-6h14l3 6z" fill="#e4e9ee"/><path d="M27 18l-8 11h5l-2 9 8-12h-5z" fill="#ffe562" stroke-width="2.200"/></g>`),
  boots: w(`<g ${S}><path d="M14 7h14v18c0 3 12 3 13 11v4H14z" fill="#4c8fe0"/><path d="M11 40h31v4H11z" fill="#3b3029"/><path d="M14 7h14v7H14z" fill="#fff6e2"/><path d="M21 21h7M21 27h8" fill="none"/></g>`),
  mag: w(`<g ${S}><path d="M8 8h11v17a5 5 0 0 0 10 0V8h11v17a16 16 0 0 1-32 0z" fill="#f0503c"/><path d="M8 8h11v8H8zM29 8h11v8H29z" fill="#fff"/></g>`),
  wall: w(`<g ${S}><path d="M12 33l-1 11M24 35v9M36 33l1 11" fill="none"/><ellipse cx="12" cy="21" rx="9" ry="12" fill="#ffcf33"/><ellipse cx="36" cy="21" rx="9" ry="12" fill="#3f9fe0"/><ellipse cx="24" cy="20" rx="10.500" ry="14" fill="#f0503c"/><path d="M19.500 14c.6-2 1.800-3 3.500-3.600" stroke="#fff" fill="none"/></g>`),
  rain: w(`<g ${S}><path d="M13 28a8 8 0 0 1 0-16 11 11 0 0 1 21-1 8.500 8.500 0 0 1 1 17z" fill="#8492ad"/><path d="M15 34l-3 8M24 34l-3 8M33 34l-3 8" stroke="#3f9fe0" stroke-width="4" fill="none"/></g>`),
  dj: w(`<g ${S}><path d="M8 27h10c4 6 12 6 18 8 4 1 5 3 5 7H8z" fill="#35b36b"/><path d="M7 41h35v3H7z" fill="#fff6e2"/><path d="M22 20l7-7 7 7M22 12l7-7 7 7" stroke="#f0503c" stroke-width="4.200" fill="none"/></g>`),
  bal: w(`<g ${S}><path d="M24 33c-1 4 2 6 0 11" fill="none"/><path d="M24 34c-9-4-14-10-14-17a14 14 0 0 1 28 0c0 7-5 13-14 17z" fill="#ff7fb0"/><path d="M24 25c-5-3-8-6-7-9 1-3 5-3 7 0 2-3 6-3 7 0 1 3-2 6-7 9z" fill="#fff" stroke-width="2"/></g>`),
};
