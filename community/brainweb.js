import * as BWData from "./brainweb-data.js";
import * as BWFirebase from "./brainweb-firebase.js";
import * as BWGraph from "./brainweb-graph.js";
import * as BWUI from "./brainweb-ui.js";

export const data = {
  appSel: null,
  networkSel: null,
  circleName: null,
  circleSkill: null,
  filterSkills: null
};

// wait for database changes to quiet down before redrawing
const REDRAW_DELAY_MS = 2000;
let drawTimer;
let hasDrawn = false;
// the user can only be added once the circle is known
let hasCircle = false;

// start the graph below the introduction, keeping at least half of
// the window for it
const placeBelowText = (networkSel) => {
  const textBottom = document.querySelector('#text').getBoundingClientRect().bottom + window.scrollY;
  document.querySelector(networkSel).style.top = `${Math.min(textBottom, window.innerHeight/2)}px`;
};

const draw = async () => {
  const filteredPeople = BWData.filterPeople({
    people: BWUI.getAttribute("people"),
    filterSkills: data.filterSkills
  });

  if(typeof filteredPeople === "undefined") {
    console.log("No people left after filtering");
    BWUI.setAttributes({spinning: false});

    return;
  }

  if(filteredPeople.length < 15) {
    console.log("Graph too small to proceed", filteredPeople.length);
    BWUI.setAttributes({spinning: false});

    return;
  }

  placeBelowText(data.networkSel);

  await BWGraph.addBrainWebToElement({
    sel: data.networkSel,
    people: filteredPeople,
    getUserDisplayName: () => BWUI.getAttribute("userDisplayName"),
    userClickFn: (user) => { BWUI.displayUserCard(filteredPeople[user.index]); }
  });

  hasDrawn = true;
  BWUI.setAttributes({spinning: false});
};

const scheduleDraw = () => {
  clearTimeout(drawTimer);
  drawTimer = setTimeout(draw, hasDrawn ? REDRAW_DELAY_MS : 0);
};

// called both when the circle arrives and when the user signs in,
// which can happen in either order
const addMe = async () => {
  if(!hasCircle) {
    return;
  }
  await BWUI.addCurrentUser({
    circleName: data.circleName,
    circleSkill: data.circleSkill,
    updateUserFn: BWFirebase.updateUser
  });
  scheduleDraw();
  BWUI.promptForSkills();
};

const dataReceived = async (circle) => {
  BWUI.databaseDicToPeopleArr(circle);
  hasCircle = true;
  scheduleDraw();
  await addMe();
};

const loginUser = async (user) => {
  await BWUI.loginUser(user);
  await addMe();
};

export const init = (params) => {
  data.appSel = params.appSel;
  data.networkSel = params.networkSel;
  data.circleName = params.circleName;
  data.circleSkill = params.circleSkill;
  data.filterSkills = params.filterSkills;

  BWUI.init({
    appSel: params.appSel,
    circleName: params.circleName,
    updateUserFn: BWFirebase.updateUser
  });

  BWFirebase.init({
    BWData,
    dataReceivedFn: dataReceived
  });

  // eslint-disable-next-line no-undef
  startFirebase();

  window.addEventListener('load', () => {
    // eslint-disable-next-line no-undef
    initApp({
      loginUserFn: loginUser,
      logoutUserFn: BWUI.logoutUser
    });
    BWFirebase.listen(data);
  });
};
