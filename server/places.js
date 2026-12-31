/* Which city somebody means by a line of text. Pure. */

/* A suburb is not a different market. */
const METRO = {
  "San Diego": ["carlsbad", "chula vista", "el cajon", "escondido", "la jolla", "national city", "oceanside", "poway", "san marcos", "vista"],
  "New York": ["brooklyn", "bronx", "queens", "flushing", "staten island", "manhattan", "new york city", "jersey city", "hoboken", "newark", "yonkers"],
  Chicago: ["arlington heights", "brookfield", "cicero", "des plaines", "downers grove", "evanston", "joliet", "la grange", "naperville", "oak brook", "oak lawn", "oak park", "schaumburg", "skokie"], Greensboro: ["high point", "winston salem"],
  Columbus: ["delaware", "dublin", "gahanna", "grove city", "hilliard", "new albany", "powell", "reynoldsburg", "westerville", "worthington"], "St. Louis": ["saint louis", "st louis", "clayton"], Detroit: ["dearborn", "ferndale", "livonia", "novi", "pontiac", "royal oak", "southfield", "sterling heights", "troy", "warren"],
  Minneapolis: ["st paul", "saint paul", "st. paul", "apple valley", "bloomington", "brooklyn park", "burnsville", "eagan", "eden prairie", "edina", "maple grove", "minnetonka", "plymouth"], Cleveland: ["akron", "lakewood"],
  "Washington DC": ["washington", "bethesda", "silver spring", "rockville"], "Arlington VA": ["arlington", "mclean", "tysons", "reston", "herndon", "alexandria", "fairfax"],
  Miami: ["fort lauderdale", "coral gables", "doral", "hialeah"], Orlando: ["altamonte springs", "apopka", "kissimmee", "lake buena vista", "lake mary", "maitland", "ocoee", "oviedo", "sanford", "winter garden", "winter park"],
  Tampa: ["st petersburg", "st. petersburg", "clearwater", "brandon"], Houston: ["galveston", "the woodlands", "sugar land", "katy", "pasadena tx"],
  Dallas: ["plano", "irving", "richardson", "frisco", "garland", "addison"], DFW: ["dallas/fort worth", "dallas-fort worth", "grapevine", "southlake"],
  "Bay Area": ["san francisco", "oakland", "san jose", "palo alto", "mountain view", "santa clara", "sunnyvale", "san mateo", "redwood city", "berkeley", "fremont"],
  "Los Angeles": ["long beach", "santa monica", "burbank", "pasadena", "el segundo", "glendale", "culver city"], Seattle: ["bellevue", "tacoma", "redmond", "kirkland", "everett", "renton"],
  Boston: ["cambridge", "somerville", "waltham", "quincy", "newton"], Philadelphia: ["camden", "norristown", "king of prussia"],
  Denver: ["boulder", "littleton", "aurora", "westminster", "lakewood co"], "Columbia SC": ["columbia"], "San Antonio": ["boerne", "new braunfels"], Phoenix: ["tempe", "scottsdale", "chandler", "mesa", "glendale az"],
  Atlanta: ["alpharetta", "marietta", "decatur", "sandy springs"], Portland: ["beaverton", "hillsboro", "gresham"], Austin: ["round rock", "cedar park"], Raleigh: ["durham", "cary", "chapel hill"], Milwaukee: ["waukesha", "wauwatosa"], Pittsburgh: ["cranberry township"],
};
/* states for the names that exist more than once, so a Portland, ME job is not
   drawn in Oregon and a Columbus, GA one is not drawn in Ohio */
const CITY_STATE = { "San Diego": "CA", "New York": "NY", Chicago: "IL", Greensboro: "NC", Columbus: "OH", "St. Louis": "MO",
  Detroit: "MI", Minneapolis: "MN", Cleveland: "OH", "Washington DC": "DC|MD", "Arlington VA": "VA", Miami: "FL", Orlando: "FL",
  Tampa: "FL", Houston: "TX", Dallas: "TX", DFW: "TX", "Fort Worth": "TX", Austin: "TX", "San Antonio": "TX", "Bay Area": "CA", "Los Angeles": "CA", Fresno: "CA",
  Seattle: "WA", Boston: "MA", Philadelphia: "PA|NJ", Pittsburgh: "PA", Denver: "CO", "Colorado Springs": "CO", "Columbia SC": "SC", Phoenix: "AZ", Tucson: "AZ",
  Portland: "OR", Jacksonville: "FL", Atlanta: "GA", Cincinnati: "OH|KY", Omaha: "NE", "Little Rock": "AR", "Oklahoma City": "OK", Tulsa: "OK", Wichita: "KS",
  Indianapolis: "IN", "Fort Wayne": "IN", Toledo: "OH", Albuquerque: "NM", "Kansas City": "MO|KS", Memphis: "TN", Nashville: "TN", Knoxville: "TN",
  Louisville: "KY", Baltimore: "MD", "Salt Lake City": "UT", Milwaukee: "WI", Providence: "RI" };
const STATE_NAMES = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI",
  Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
  Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY" };
const ABBR = new Set([...Object.values(STATE_NAMES), "DC"]);

export function stateOf(loc) {
  const parts = String(loc || "").split(/[,|;]/).map((x) => x.trim()).filter(Boolean);
  for (const p of parts.slice(1)) {
    const ab = /^([A-Z]{2})\b/.exec(p);
    if (ab && ABBR.has(ab[1])) return ab[1];
    const full = Object.keys(STATE_NAMES).find((n) => p.toLowerCase().startsWith(n.toLowerCase()));
    if (full) return STATE_NAMES[full];
  }
  return null;
}
/* Which city on the list a posting belongs to, or null. */
export function metroOf(loc, names) {
  const low = String(loc || "").toLowerCase();
  if (!low.trim()) return null;
  const st = stateOf(loc);
  const okState = (name) => !st || !CITY_STATE[name] || CITY_STATE[name].split("|").includes(st);
  const has = (needle) => new RegExp("(^|[^a-z])" + needle.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&") + "([^a-z]|$)").test(low);
  /* longest first: "Fort Worth" before "Worth", "Colorado Springs" before "Colorado" */
  const sorted = [...names].sort((a, b) => b.length - a.length);
  /* the city is what comes before the state; matching the whole string would
     read "Buffalo, New York" as New York City */
  const head = low.split(/[,|;]/)[0];
  const hasHead = (needle) => new RegExp("(^|[^a-z])" + needle.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&") + "([^a-z]|$)").test(head);
  for (const n of sorted) if (n.length >= 3 && hasHead(n.toLowerCase()) && okState(n)) return n;
  for (const n of sorted) for (const a of METRO[n] || []) if ((a.includes("/") ? has(a) : hasHead(a)) && okState(n)) return n;
  return null;
}
