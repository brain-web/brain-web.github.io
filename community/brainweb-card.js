/**
 * Skill card of the logged user, used as a Vue mixin. Skills are saved
 * as soon as they are added or removed, and again when the card closes
 */

const sameSkill = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// use the spelling of an existing skill if there is one
const canonical = (skill, skills) => skills.find((s) => sameSkill(s, skill)) || skill.trim();

export const cardMixin = ({saveFn}) => ({
  data () {
    return {
      cardDraft: [], // skills shown in the card of the logged user
      typedSkill: "", // text typed but not yet entered
      skillOptions: [],
      saveStatus: "",
      saveFailed: false
    };
  },
  methods: {
    openDraft(skills) {
      this.cardDraft = [...skills];
      this.typedSkill = "";
      this.saveStatus = "";
    },
    filterFn (val, update) {
      update(() => {
        const needle = val.trim().toLowerCase();
        this.skillOptions = this.skills.filter((v) => v.toLowerCase().includes(needle));
      });
    },
    createValue (val, done) {
      if(val.trim()) {
        done(canonical(val, this.skills), 'add-unique');
      }
    },
    onSkillsChange(value) {
      this.cardDraft = value || [];
      this.typedSkill = "";
      this.$refs.skillSelect.hidePopup();
      this.save();
    },
    addTypedSkill() {
      const typed = this.typedSkill.trim();
      this.typedSkill = "";
      if(typed && !this.cardDraft.some((s) => sameSkill(s, typed))) {
        this.cardDraft.push(canonical(typed, this.skills));
      }
    },
    hasUnsavedSkills() {
      const me = this.people.find((p) => p.uid === this.uid);

      return Boolean(me) && (this.saveFailed || JSON.stringify(me.skills) !== JSON.stringify(this.cardDraft));
    },

    onSaveError() {
      this.saveFailed = true; // so that it is tried again
      this.saveStatus = "Not saved";
      this.$q.notify({color: 'negative', message: 'Your skills could not be saved. Please try again.'});
    },

    /**
     * Save the skills of the logged user, if they changed
     * @returns {boolean} false if saving failed
     */
    async save() {
      if(!this.hasUnsavedSkills()) {
        return true;
      }
      const me = this.people.find((p) => p.uid === this.uid);
      me.skills = [...this.cardDraft];
      this.skills.push(...me.skills.filter((s) => !this.skills.includes(s)));
      this.saveStatus = "Saving…";
      try {
        await saveFn();
      } catch (err) {
        this.onSaveError();

        return false;
      }
      this.saveFailed = false;
      this.saveStatus = "Saved";

      return true;
    },
    async saveAndClose() {
      this.addTypedSkill();
      if(await this.save()) {
        this.displayCard = false;
        this.$q.notify({color: 'positive', message: 'Your skills are saved'});
      }
    },

    // closing the card by other means than the Save button
    async onCardHide() {
      if(this.uid === null || this.cardUID !== this.uid) {
        return;
      }
      this.addTypedSkill();
      if(this.hasUnsavedSkills() && await this.save()) {
        this.$q.notify({color: 'positive', message: 'Your skills are saved'});
      }
    }
  }
});
