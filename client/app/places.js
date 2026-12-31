/* The pages there are, and where the sign for each one hangs in the picture on the
   front. There are two pictures of the same city: a tall one and a wide one. */
export const ORDER = ["money", "career", "projects", "calendar"];
export const art = (f) => (window.ART ? window.ART(f) : `/art/${f}?v=4`);
/* the names the pictures go by */
const FILE = { money: "finances", career: "career", projects: "projects", calendar: "calendar" };
/* a sign is [left, top, width, height] */
export const PICTURE = {
  tall: { w: 390, h: 844, base: "city.webp", glow: (n) => `city-${FILE[n]}.webp`, sign: { money: [43, 226, 168, 106], career: [174, 343, 154, 120], projects: [27, 474, 177, 103], calendar: [186, 588, 164, 107] } },
  wide: { w: 1440, h: 900, base: "wide.webp", glow: (n) => `wide-${FILE[n]}.webp`, sign: { money: [196, 186, 286, 180], career: [966, 216, 262, 204], projects: [158, 414, 301, 175], calendar: [948, 474, 279, 182] } },
};
