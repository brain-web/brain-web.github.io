/**
 * Adds the logged user to the circle
 */

import * as BWData from "./brainweb-data.js";

export const findPerson = (app, uid) => app.people.find((p) => p.uid === uid);

// add the logged user if they are not in the circle yet
const addNewUser = async (app, {uid, circleSkill}) => {
  const {login} = await BWData.fetchUserInfoFromGitHub(uid);
  // signed out, or added by a concurrent call while waiting
  if(app.uid !== uid || findPerson(app, uid)) {
    return false;
  }
  app.userDisplayName = app.userDisplayName || login;
  app.people.push({
    displayname: app.userDisplayName,
    username: login,
    uid,
    skills: circleSkill?[circleSkill]:[]
  });

  return true;
};

const addCircleSkill = (person, circleSkill) => {
  if(!circleSkill || person.skills.map((s) => s.toLowerCase()).includes(circleSkill)) {
    return false;
  }
  person.skills.push(circleSkill);

  return true;
};

/**
 * Make sure the logged user is in the circle. Must only be called once
 * the circle has been received, or their skills would be overwritten
 * @param {object} app Vue app holding the people of the circle
 * @param {object} options circleSkill, and saveFn to write the user
 * @returns {void}
 */
export const addUser = async (app, {circleSkill, saveFn}) => {
  const {uid} = app;
  // do not add if no user is logged in
  if(uid === null) {
    return;
  }

  const person = findPerson(app, uid);
  const changed = person ? addCircleSkill(person, circleSkill) : await addNewUser(app, {uid, circleSkill});
  if(findPerson(app, uid)) {
    app.userGitHubName = findPerson(app, uid).username;
  }
  if(changed) {
    try {
      await saveFn();
    } catch (err) {
      app.$q.notify({color: 'negative', message: 'You could not be added. Please reload the page.'});
    }
  }
};
