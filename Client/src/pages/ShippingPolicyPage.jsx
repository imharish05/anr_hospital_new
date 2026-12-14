import React from 'react';
import PolicyPageView from '../components/PolicyPageView';
import { SHIPPING_POLICY_DEFAULTS } from '../content/policyDefaults';

const ShippingPolicyPage = () => (
  <PolicyPageView
    settingKey="policy_shipping"
    defaults={SHIPPING_POLICY_DEFAULTS}
    breadcrumbLabel="Shipping & Delivery Policy"
    actionLinks={[
      { label: 'Track Order', to: '/account' },
      { label: 'Bulk Desk', to: '/bulk-order' },
      { label: 'Refund Policy', to: '/cancellation-refund-policy' },
    ]}
  />
);

export default ShippingPolicyPage;
