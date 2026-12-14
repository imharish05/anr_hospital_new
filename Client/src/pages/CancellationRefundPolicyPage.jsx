import React from 'react';
import PolicyPageView from '../components/PolicyPageView';
import { REFUND_POLICY_DEFAULTS } from '../content/policyDefaults';

const CancellationRefundPolicyPage = () => (
  <PolicyPageView
    settingKey="policy_refund"
    defaults={REFUND_POLICY_DEFAULTS}
    breadcrumbLabel="Cancellation & Refund Policy"
    actionLinks={[
      { label: 'My Orders', to: '/account' },
      { label: 'Contact Us', to: '/contact' },
      { label: 'Shipping Policy', to: '/shipping-policy' },
    ]}
  />
);

export default CancellationRefundPolicyPage;
