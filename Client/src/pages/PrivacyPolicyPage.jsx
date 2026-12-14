import React from 'react';
import PolicyPageView from '../components/PolicyPageView';
import { PRIVACY_POLICY_DEFAULTS } from '../content/policyDefaults';

const PrivacyPolicyPage = () => (
  <PolicyPageView
    settingKey="policy_privacy"
    defaults={PRIVACY_POLICY_DEFAULTS}
    breadcrumbLabel="Privacy Policy"
    actionLinks={[
      { label: 'Contact Desk', to: '/contact' },
      { label: 'Terms & Conditions', to: '/terms' },
      { label: 'Shipping Policy', to: '/shipping-policy' },
    ]}
  />
);

export default PrivacyPolicyPage;
