import React from 'react';
import PolicyPageView from '../components/PolicyPageView';
import { TERMS_POLICY_DEFAULTS } from '../content/policyDefaults';

const TermsPage = () => (
  <PolicyPageView
    settingKey="policy_terms"
    defaults={TERMS_POLICY_DEFAULTS}
    breadcrumbLabel="Terms and Conditions"
    actionLinks={[
      { label: 'Refund Policy', to: '/cancellation-refund-policy' },
      { label: 'Privacy Policy', to: '/privacy-policy' },
      { label: 'Contact Us', to: '/contact' },
    ]}
  />
);

export default TermsPage;
