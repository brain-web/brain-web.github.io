/**
 * Keeps the latest layout in localStorage
 */

// change the version whenever the layout algorithm changes
const CACHE_KEY = 'brainweb-layout';
const CACHE_VERSION = 4;

// FNV-1a
const hash = (str) => {
  let h = 0x811c9dc5;
  for(let i=0; i<str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
  }

  return (h >>> 0).toString(16);
};

export const getSignature = (people) => hash(JSON.stringify([
  CACHE_VERSION,
  people.map((p) => [p.uid, p.displayname, p.skills])
]));

export const loadLayout = (signature, width, height) => {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY));
    if(!cache || cache.signature !== signature) {
      return null;
    }

    // fit the cached positions to the current size
    const scale = Math.min(width/cache.width, height/cache.height);
    // (the grid of people without skills stays in its corner)
    for(const node of cache.network.nodes.filter((n) => !n.isolated)) {
      node.x = width/2 + (node.x - cache.width/2)*scale;
      node.y = height/2 + (node.y - cache.height/2)*scale;
    }

    return cache;
  } catch (err) {
    return null;
  }
};

// must be called after d3 has replaced link ids by node objects
export const saveLayout = (signature, {nodes, links}, {width, height, radius}) => {
  const network = {
    nodes: nodes.map(({id, group, x, y, isolated}) => ({id, group, x, y, isolated})),
    links: links.map(({source, target, value}) => ({source: source.id, target: target.id, value}))
  };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({signature, width, height, radius, network}));
  } catch (err) {
    console.log('Could not cache the layout', err);
  }
};
