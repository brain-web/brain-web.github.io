/* globals d3 */
/* eslint-disable no-invalid-this */

import {getSignature, loadLayout, saveLayout} from "./brainweb-cache.js";

const drag = (simulation) => {
  const dragstarted = (d) => {
    d3.event.sourceEvent.preventDefault();
    if (!d3.event.active) { simulation.alphaTarget(0.3).restart(); }
    d.fx = d.x;
    d.fy = d.y;
  };
  const dragged = (d) => {
    d3.event.sourceEvent.preventDefault();
    d.fx = d3.event.x;
    d.fy = d3.event.y;
  };
  const dragended = (d) => {
    d3.event.sourceEvent.preventDefault();
    if (!d3.event.active) { simulation.alphaTarget(0); }
    d.fx = null;
    d.fy = null;
  };

  return d3.drag()
    .on("start", dragstarted)
    .on("drag", dragged)
    .on("end", dragended);
};

// links pull their ends at least this close, however far apart they start
const MAX_LINK_LENGTH = 40;

// ticks computed before drawing, and the short animated settle that follows
const SILENT_TICKS = 250;
const SETTLE_ALPHA = 0.1;
const SETTLE_ALPHA_DECAY = 0.08;

let currentSimulation;

// replaces the previous simulation, without starting it
const createSimulation = (nodes, links) => {
  if(currentSimulation) {
    currentSimulation.stop();
  }
  currentSimulation = d3.forceSimulation(nodes)
    .velocityDecay(0.4)
    .force(
      "link",
      d3.forceLink(links)
        .id((d) => d.id)
        .distance((link) => {
          const dist = Math.sqrt((link.source.x - link.target.x)**2 + (link.source.y - link.target.y)**2);

          return Math.min(dist, MAX_LINK_LENGTH);
        }))
    .force("collision", d3.forceCollide(5))
    .stop();
  window.theSimulation = currentSimulation;

  return currentSimulation;
};

const settle = (simulation, ticked, {isCached, onSettledFn}) => {
  // cached positions are already settled
  if(!isCached) {
    for(let i=0; i<SILENT_TICKS; i++) {
      simulation.tick();
    }
    onSettledFn();
  }
  ticked();
  simulation
    .on("tick", ticked)
    .alpha(SETTLE_ALPHA)
    .alphaDecay(SETTLE_ALPHA_DECAY)
    .restart();
};

const chart = (data, {width, height, radius, userClickFn, isCached, onSettledFn}) => {
  const zoom = 1;
  const {nodes, links} = data;

  const simulation = createSimulation(nodes, links);

  const mouseover = () => {
    d3.select(this).transition()
      .duration(50)
      .attr("r", radius * zoom * 1.5);
  };

  const mouseout = () => {
    d3.select(this).transition()
      .duration(50)
      .attr("r", radius * zoom);
  };

  const svg = d3.create("svg")
    .attr("viewBox", [0, 0, width, height])
    .attr("style", "background-color: rgba(0,0,0,0)");
  window.theSVG = svg;

  const link = svg.append("g")
    .attr("stroke", "#faa")
    .attr("stroke-opacity", 0.3)
    .selectAll("line")
    .data(links)
    .join("line")
    .attr('class', 'link')
    .attr("stroke-width", (d) => zoom * d.value**(1/4));

  const node = svg.append("g")
    .selectAll(".node")
    .data(nodes)
    .join("g")
    .attr('class', 'node')
    .call(drag(simulation));

  const scale = d3.scaleOrdinal(d3.schemePaired);
  node.append('circle')
    .attr('class', (d) => d.classes || '')
    .attr("r", radius * zoom)
    .attr("fill", (d) => scale(d.group))
    .on("click", (d) => {
      const {index} = d;
      userClickFn(data.nodes[index]);
    })
    .on("mouseover", mouseover)
    .on("mouseout", mouseout);

  node.append("text")
    .attr('class', (d) => (d.classes || '') + ' name')
    .text((d) => d.id)
    .attr('x', 6)
    .attr('y', 3);

  const ticked = () => {
    link
      .attr("x1", (d) => d.source.x)
      .attr("y1", (d) => d.source.y)
      .attr("x2", (d) => d.target.x)
      .attr("y2", (d) => d.target.y);

    node
      .attr("transform", (d) => `translate(${d.x}, ${d.y})`);
  };

  settle(simulation, ticked, {isCached, onSettledFn});

  return svg.node();
};

const getUuid = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(16);
const worker = new Worker('./worker.js');
const workerFnWrapper = (method, param) => new Promise((resolve, reject) => {
  const uuid = getUuid();
  worker.postMessage({
    id: uuid,
    method,
    param
  });

  const handleMessage = (ev) => {
    if (ev.data.id === uuid) {
      worker.removeEventListener('message', handleMessage);
      const { result, error } = ev.data;
      if(result) { resolve(result); }
      if(error) { reject(error); }
    }
  };
  worker.addEventListener('message', handleMessage);
});

let latestSignature;

// functions used from the console and by the skill search
const addConsoleFunctions = (prunedNetwork) => {

  /**
   * Debug function to download the network. Call from the console.
   * @returns {void}
   */
  window.saveNetwork = () => {
    const text = JSON.stringify(prunedNetwork, null, 2);
    const elem = document.createElement("a");
    elem.setAttribute("href", "data:text/plain;charset=utf-8," + encodeURIComponent(text));
    elem.setAttribute("download", "network.json");
    elem.click();
  };

  window.updateNetwork = (filterPeople) => {
    window.theSVG
      .selectAll(".node")
      .filter((d) => !filterPeople.includes(d.id))
      .attr("visibility", "hidden");
    window.theSVG
      .selectAll(".node")
      .filter((d) => filterPeople.includes(d.id))
      .attr("visibility", "visible");
  };
};

const markUser = ({nodes}, userDisplayName) => {
  for(const node of nodes) {
    if(node.id === userDisplayName) {
      node.classes = "logged";
    }
  }
};

// draw and display
const draw = (el, {prunedNetwork, radius, isCached}, {signature, width, height, userClickFn}) => {
  const mysvg = chart(prunedNetwork, {
    width,
    height,
    radius,
    userClickFn,
    isCached,
    onSettledFn: () => saveLayout(signature, prunedNetwork, {width, height, radius})
  });
  el.innerHTML = "";
  el.appendChild(mysvg);
};

const computeLayout = async (signature, {people, width, height}) => {
  const cache = loadLayout(signature, width, height);
  if(cache) {
    return {prunedNetwork: cache.network, radius: cache.radius, isCached: true};
  }

  try {
    const result = await workerFnWrapper('addBrainWebToElement', {people, width, height});

    return Object.assign({isCached: false}, result);
  } catch (err) {
    // allow the same data to be tried again
    latestSignature = null;
    throw err;
  }
};

/**
 * Create and add a BrainWeb graph to document. Does nothing if the
 * people and their skills are the same as in the latest call
 * @param {string} sel Selector for the element where the graph will be added
 * @param {array} people People in the graph
 * @param {function} getUserDisplayName Returns the name of the current user
 * @param {function} userClickFn Function to call when a user node is clicked
 * @returns {void}
 */
export const addBrainWebToElement = async ({
  sel,
  people,
  getUserDisplayName,
  userClickFn
}) => {
  const signature = getSignature(people);
  if(signature === latestSignature) {
    return;
  }
  latestSignature = signature;

  const el = document.querySelector(sel);
  const width = el.offsetWidth;
  const height = el.offsetHeight;

  // compute the network
  const layout = await computeLayout(signature, {people, width, height});

  // newer data arrived while computing
  if(signature !== latestSignature) {
    return;
  }

  markUser(layout.prunedNetwork, getUserDisplayName());
  draw(el, layout, {signature, width, height, userClickFn});
  addConsoleFunctions(layout.prunedNetwork);
};
