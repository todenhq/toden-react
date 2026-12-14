import type { TextAvailability } from './types';
import { ADDRESS, BUSINESS, all } from './customisable-where';

/** The customisable texts for the address and business screens. */
export const FLOW_TEXTS: Record<string, TextAvailability> = {
  ...all(
    [
      // The intro's badge and stage texts are retired (2026-12-02): the screen
      // no longer shows them, so a workflow is no longer offered them.
      'address.intro.title',
      'address.intro.description',
      'address.intro.step1.title',
      'address.intro.step1.caption',
      'address.intro.step2.title',
      'address.intro.step2.caption',
      'address.intro.step2.caption.background',
      'address.intro.step3.title',
      'address.intro.step3.caption',
      'address.intro.howItWorks.title',
      'address.intro.howItWorks.body',
      'address.intro.howItWorks.body.background',
      'address.intro.control.title',
      'address.intro.control.body',
      'address.intro.privacy.title',
      'address.intro.privacy.body',
      'address.intro.start',
      'address.search.title',
      'address.search.description',
      'address.currentLocation.title',
      'address.currentLocation.hint',
      'address.search.pinInstead',
      'address.skip',
      'address.pin.description',
      'address.pin.detailsHint',
      'address.pin.editDetails',
      'address.locate.button',
      'address.labelDecision.title',
      'address.labelDecision.keep',
      'address.labelDecision.adopt',
      'address.details.title',
      'address.details.hint',
      'address.review.description',
      'address.review.edit',
      'address.review.confirm',
      'address.presence.badge',
      'address.presence.title',
      'address.presence.description',
      'address.presence.step1.stage',
      'address.presence.step1.title',
      'address.presence.step1.caption',
      'address.presence.step2.stage',
      'address.presence.step2.title',
      'address.presence.step2.caption',
      'address.presence.step3.stage',
      'address.presence.step3.title',
      'address.presence.step3.caption',
    ],
    ADDRESS,
  ),
  ...all(
    [
      'address.pin.title',
      'address.review.title',
      'address.review.badge',
      'address.entrance.title',
      'address.entrance.description.framing',
      'address.entrance.description.photo',
      'address.entrance.framePill',
      'address.entrance.frameHint',
      'address.entrance.useView',
      'address.photo.cta',
      'address.photo.hint',
      'address.entrance.continueWithoutPhoto',
    ],
    { ...ADDRESS, subject: 'individual' },
  ),
  // The "allow all the time" screen (mobile only): its title, description
  // and buttons, and the success card's title when checks stay off. Its
  // reasons and what-to-tap hints keep the SDK's wording (the 300 cap).
  ...all(['address.background.allow', 'address.background.later', 'address.presence.off.title'], ADDRESS),
  ...all(['address.background.title', 'address.background.description'], { ...ADDRESS, subject: 'individual' }),
  ...all(
    ['address.background.title.business', 'address.background.description.business'],
    { ...ADDRESS, subject: 'business' },
  ),
  ...all(
    [
      'address.search.title.business',
      'address.pin.title.business',
      'address.entrance.description.photo.business',
      'address.review.title.business',
      'address.review.badge.business',
    ],
    { ...ADDRESS, subject: 'business' },
  ),

  // The bank account step's texts are catalogue keys but not listed here:
  // the list stays at its 300 cap (user decision 2026-11-29), so the bank
  // step keeps the SDK's wording.

  ...all(
    [
      'business.details.title',
      'business.details.description',
      'business.details.countryLabel',
      'business.search.notListedTitle',
      'business.search.notListedBody',
      'business.details.registrationNumberLabel',
      'business.details.nameLabel',
      'business.details.checkNote',
      'business.details.confirm',
      'business.companyInfo.title',
      'business.companyInfo.description',
      'business.contactEmail.label',
      'business.contactEmail.hint',
    ],
    BUSINESS,
  ),
  ...all(['business.documents.title', 'business.documents.description'], { ...BUSINESS, step: 'businessDocuments' }),
  ...all(
    [
      'business.applicant.title',
      'business.applicant.description',
      'business.applicant.notice',
      'business.applicant.whoLabel',
      'business.applicant.notListed',
      'business.applicant.selfNote',
      'business.applicant.roleLabel',
    ],
    { ...BUSINESS, step: 'applicant' },
  ),
  ...all(
    [
      'keyPeople.title',
      'keyPeople.description',
      'keyPeople.hints.skippable',
      'keyPeople.section.ubos.add',
      'keyPeople.section.shareholders.add',
      'keyPeople.section.representatives.description',
      'keyPeople.section.representatives.add',
      'keyPeople.pending.title',
      'keyPeople.pending.body',
      'keyPeople.await.intro',
      'keyPeople.await.allDone',
      'keyPeople.await.linkValidity',
    ],
    { ...BUSINESS, step: 'keyPeople' },
  ),
};
